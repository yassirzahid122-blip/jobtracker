-- Original table (same shape Hibernate created before Flyway was added).
-- On an existing database Flyway skips this file (baseline = version 1).
CREATE TABLE IF NOT EXISTS job_applications (
    id               BIGINT       NOT NULL AUTO_INCREMENT,
    company_name     VARCHAR(255),
    job_title        VARCHAR(255),
    location         VARCHAR(255),
    job_url          VARCHAR(255),
    application_date DATE,
    status           VARCHAR(30),
    notes            VARCHAR(1000),
    PRIMARY KEY (id)
);
