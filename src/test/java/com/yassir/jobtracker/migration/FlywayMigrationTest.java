package com.yassir.jobtracker.migration;

import com.yassir.jobtracker.JobtrackerApplication;
import com.yassir.jobtracker.dto.RegisterRequest;
import com.yassir.jobtracker.service.UserService;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.mysql.MySQLContainer;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * Runs the Flyway migrations in src/main/resources/db/migration against a real MySQL,
 * because the other tests use H2 with Flyway turned off.
 *
 * Which MySQL:
 *  - by default a throwaway Docker container (mysql:8.4, same as docker-compose.yml);
 *    the tests are skipped when Docker is not available;
 *  - or any server you point it at, as a user allowed to create databases:
 *      mvnw test -Dtest=FlywayMigrationTest -DmigrationTest.url=jdbc:mysql://localhost:3317/
 *                -DmigrationTest.user=root -DmigrationTest.password=
 *    Each test creates its own database (migration_test_...) and drops it afterwards.
 *    Never point this at a server whose data you care about.
 */
class FlywayMigrationTest {

    private static final String JDBC_OPTIONS = "?allowPublicKeyRetrieval=true&useSSL=false";

    private static MySQLContainer mysql;
    private static String serverUrl;
    private static String user;
    private static String password;
    private static final List<String> createdDatabases = new ArrayList<>();

    @BeforeAll
    static void startDatabase() {
        String url = System.getProperty("migrationTest.url");

        if (url != null && !url.isBlank()) {
            serverUrl = url.endsWith("/") ? url : url + "/";
            user = System.getProperty("migrationTest.user", "root");
            password = System.getProperty("migrationTest.password", "");
            return;
        }

        assumeTrue(DockerClientFactory.instance().isDockerAvailable(),
                "Docker is not available: skipping the MySQL migration tests "
                        + "(or pass -DmigrationTest.url=... to use another MySQL server)");

        mysql = new MySQLContainer("mysql:8.4").withUsername("root").withPassword("test");
        mysql.start();

        serverUrl = "jdbc:mysql://" + mysql.getHost() + ":" + mysql.getMappedPort(3306) + "/";
        user = "root";
        password = "test";
    }

    @AfterAll
    static void cleanUp() throws SQLException {
        if (serverUrl != null) {
            for (String name : createdDatabases) {
                execute(serverUrl + JDBC_OPTIONS, "DROP DATABASE IF EXISTS " + name);
            }
        }
        if (mysql != null) {
            mysql.stop();
        }
    }

    // ---------- tests ----------

    @Test
    void freshDatabaseMigratesToLatestVersion() throws SQLException {
        String url = createDatabase();

        MigrateResult result = flyway(url).migrate();

        assertThat(result.success).isTrue();
        assertThat(result.targetSchemaVersion).isEqualTo("2");
        assertThat(tables(url)).contains("job_applications", "users", "status_changes");
        assertThat(columnType(url, "job_applications", "status")).isEqualTo("varchar(30)");
        assertThat(columnType(url, "job_applications", "job_url")).isEqualTo("varchar(2048)");
    }

    @Test
    void databaseCreatedByHibernateIsUpgradedWithoutLosingData() throws SQLException {
        String url = createDatabase();
        createLegacySchemaWithData(url);

        MigrateResult result = flyway(url).migrate();

        assertThat(result.success).isTrue();
        assertThat(result.targetSchemaVersion).isEqualTo("2");

        // every row is still there, and the one without a status is now APPLIED
        assertThat(queryLong(url, "SELECT COUNT(*) FROM job_applications")).isEqualTo(3);
        assertThat(queryLong(url, "SELECT COUNT(*) FROM job_applications WHERE status IS NULL")).isZero();
        assertThat(queryLong(url,
                "SELECT COUNT(*) FROM job_applications WHERE company_name = 'NoStatus' AND status = 'APPLIED'"))
                .isEqualTo(1);

        // the ENUM became a VARCHAR, so new statuses can be stored
        assertThat(columnType(url, "job_applications", "status")).isEqualTo("varchar(30)");
        execute(url, "UPDATE job_applications SET status = 'NO_RESPONSE' WHERE company_name = 'Acme'");

        // each existing application got the first entry of its status timeline
        assertThat(queryLong(url, "SELECT COUNT(*) FROM status_changes")).isEqualTo(3);
    }

    @Test
    void applicationStartsOnFreshDatabaseAndEntitiesMatchTheSchema() throws SQLException {
        String url = createDatabase();

        // Spring runs Flyway itself; Hibernate "validate" fails the start-up
        // if an entity does not match the tables the migrations created.
        try (ConfigurableApplicationContext context = startApplication(url)) {
            assertThat(context.isRunning()).isTrue();
        }
        assertThat(queryLong(url, "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1"))
                .isEqualTo(2);
    }

    @Test
    void applicationUpgradesHibernateDatabaseAndFirstAccountGetsOldApplications() throws SQLException {
        String url = createDatabase();
        createLegacySchemaWithData(url);

        try (ConfigurableApplicationContext context = startApplication(url)) {
            UserService users = context.getBean(UserService.class);
            users.register(new RegisterRequest("first-user", "password123"));
            users.register(new RegisterRequest("second-user", "password123"));
        }

        assertThat(queryLong(url,
                "SELECT COUNT(*) FROM job_applications a JOIN users u ON a.user_id = u.id "
                        + "WHERE u.username = 'first-user'"))
                .isEqualTo(3);
    }

    // ---------- helpers ----------

    /** The table exactly as Hibernate created it before Flyway was added. */
    private static void createLegacySchemaWithData(String url) throws SQLException {
        execute(url, """
                CREATE TABLE job_applications (
                    id BIGINT NOT NULL AUTO_INCREMENT,
                    application_date DATE,
                    company_name VARCHAR(255),
                    job_title VARCHAR(255),
                    job_url VARCHAR(255),
                    location VARCHAR(255),
                    notes VARCHAR(1000),
                    status ENUM ('ACCEPTED','APPLIED','INTERVIEW','REJECTED'),
                    PRIMARY KEY (id)
                ) ENGINE=InnoDB""");
        execute(url, """
                INSERT INTO job_applications (application_date, company_name, job_title, status) VALUES
                    ('2026-11-01', 'Acme', 'Developer', 'INTERVIEW'),
                    ('2026-11-05', 'NoStatus', 'Developer', NULL),
                    (NULL, 'NoDate', 'Developer', 'APPLIED')""");
    }

    private static ConfigurableApplicationContext startApplication(String url) {
        return new SpringApplicationBuilder(JobtrackerApplication.class).run(
                // Use the real settings (Flyway baseline etc.), not the H2 test ones
                // that src/test/resources/application.properties puts first on the classpath
                "--spring.config.location=file:src/main/resources/application.properties",
                "--spring.datasource.url=" + url,
                "--spring.datasource.username=" + user,
                "--spring.datasource.password=" + password,
                "--spring.flyway.enabled=true",
                "--spring.jpa.hibernate.ddl-auto=validate",
                "--server.port=0",
                "--spring.devtools.restart.enabled=false");
    }

    private static Flyway flyway(String url) {
        // same settings as src/main/resources/application.properties
        return Flyway.configure()
                .dataSource(url, user, password)
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .baselineVersion("1")
                .load();
    }

    private static String createDatabase() throws SQLException {
        String name = "migration_test_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        execute(serverUrl + JDBC_OPTIONS, "CREATE DATABASE " + name);
        createdDatabases.add(name);
        return serverUrl + name + JDBC_OPTIONS;
    }

    private static void execute(String url, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(url, user, password);
             Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    private static long queryLong(String url, String sql) throws SQLException {
        try (Connection connection = DriverManager.getConnection(url, user, password);
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery(sql)) {
            rs.next();
            return rs.getLong(1);
        }
    }

    private static List<String> tables(String url) throws SQLException {
        List<String> names = new ArrayList<>();
        try (Connection connection = DriverManager.getConnection(url, user, password);
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery(
                     "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()")) {
            while (rs.next()) {
                names.add(rs.getString(1).toLowerCase());
            }
        }
        return names;
    }

    private static String columnType(String url, String table, String column) throws SQLException {
        try (Connection connection = DriverManager.getConnection(url, user, password);
             Statement statement = connection.createStatement();
             ResultSet rs = statement.executeQuery(
                     "SELECT column_type FROM information_schema.columns WHERE table_schema = DATABASE() "
                             + "AND table_name = '" + table + "' AND column_name = '" + column + "'")) {
            return rs.next() ? rs.getString(1).toLowerCase() : null;
        }
    }
}
