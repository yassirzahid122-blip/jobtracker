package com.yassir.jobtracker.controller;

import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.repository.UserRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Full-stack tests: security + controllers + services + H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiIntegrationTest {

    private static final String VALID_APPLICATION = """
            {
              "companyName": "Northwind Labs",
              "jobTitle": "Junior Developer",
              "location": "Casablanca",
              "jobUrl": "https://example.com/job",
              "applicationDate": "2026-12-01",
              "status": "APPLIED",
              "contactEmail": "hr@example.com"
            }
            """;

    @Autowired
    private MockMvc mvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private String alice;
    private String bob;

    @BeforeEach
    void createUsers() {
        alice = "alice-" + UUID.randomUUID().toString().substring(0, 8);
        bob = "bob-" + UUID.randomUUID().toString().substring(0, 8);
        userRepository.save(new User(alice, passwordEncoder.encode("password123")));
        userRepository.save(new User(bob, passwordEncoder.encode("password123")));
    }

    private Long createApplicationAs(String username) throws Exception {
        MvcResult result = mvc.perform(post("/api/applications")
                        .with(user(username)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_APPLICATION))
                .andExpect(status().isCreated())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        String id = body.replaceAll(".*\"id\"\\s*:\\s*(\\d+).*", "$1");
        return Long.valueOf(id);
    }

    // ---------- security ----------

    @Test
    void apiRequiresLogin() throws Exception {
        mvc.perform(get("/api/applications"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void dashboardRedirectsToLoginPage() throws Exception {
        mvc.perform(get("/").accept(MediaType.TEXT_HTML))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", containsString("/login.html")));
    }

    @Test
    void changesWithoutCsrfTokenAreRejected() throws Exception {
        mvc.perform(post("/api/applications")
                        .with(user(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_APPLICATION))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginWorksWithCorrectPassword() throws Exception {
        mvc.perform(post("/login").with(csrf())
                        .param("username", alice)
                        .param("password", "password123"))
                .andExpect(status().isOk());

        mvc.perform(post("/login").with(csrf())
                        .param("username", alice)
                        .param("password", "wrong-password"))
                .andExpect(status().isUnauthorized());
    }

    // ---------- registration ----------

    @Test
    void registerCreatesAccountAndRejectsDuplicates() throws Exception {
        String body = """
                {"username": "new-user-%s", "password": "password123"}
                """.formatted(UUID.randomUUID().toString().substring(0, 8));

        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("That username is already taken"));
    }

    @Test
    void registerValidatesPasswordLength() throws Exception {
        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\": \"shorty\", \"password\": \"123\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.password").exists());
    }

    // ---------- applications ----------

    @Test
    void createListUpdateAndDelete() throws Exception {
        Long id = createApplicationAs(alice);

        mvc.perform(get("/api/applications").with(user(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].companyName").value("Northwind Labs"))
                .andExpect(jsonPath("$[0].followUpDate").value("2026-12-08"));

        mvc.perform(put("/api/applications/" + id)
                        .with(user(alice)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_APPLICATION.replace("\"APPLIED\"", "\"INTERVIEW\"")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INTERVIEW"));

        mvc.perform(get("/api/applications/" + id + "/history").with(user(alice)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[1].fromStatus").value("APPLIED"))
                .andExpect(jsonPath("$[1].toStatus").value("INTERVIEW"));

        mvc.perform(delete("/api/applications/" + id).with(user(alice)).with(csrf()))
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/applications/" + id).with(user(alice)))
                .andExpect(status().isNotFound());
    }

    @Test
    void validationErrorsAreReturnedPerField() throws Exception {
        mvc.perform(post("/api/applications")
                        .with(user(alice)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"companyName": "", "jobTitle": "Dev", "status": "APPLIED",
                                 "jobUrl": "not-a-url", "contactEmail": "nope"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.companyName").value("Company name is required"))
                .andExpect(jsonPath("$.errors.jobUrl").exists())
                .andExpect(jsonPath("$.errors.contactEmail").exists());
    }

    @Test
    void usersOnlySeeTheirOwnApplications() throws Exception {
        Long id = createApplicationAs(alice);

        mvc.perform(get("/api/applications").with(user(bob)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        mvc.perform(get("/api/applications/" + id).with(user(bob)))
                .andExpect(status().isNotFound());

        mvc.perform(delete("/api/applications/" + id).with(user(bob)).with(csrf()))
                .andExpect(status().isNotFound());
    }

    @Test
    void exportReturnsCsvFile() throws Exception {
        createApplicationAs(alice);

        mvc.perform(get("/api/applications/export").with(user(alice)))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("job-applications.csv")))
                .andExpect(content -> {
                    String csv = content.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
                    org.assertj.core.api.Assertions.assertThat(csv).contains("\"Northwind Labs\"", "\"Junior Developer\"");
                });
    }

    // ---------- client errors stay 4xx ----------

    @Test
    void nonNumericIdIsBadRequest() throws Exception {
        mvc.perform(get("/api/applications/abc").with(user(alice)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void unsupportedMethodIsMethodNotAllowed() throws Exception {
        mvc.perform(post("/api/applications/1").with(user(alice)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_APPLICATION))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void wrongContentTypeIsUnsupportedMediaType() throws Exception {
        mvc.perform(post("/api/applications").with(user(alice)).with(csrf())
                        .contentType(MediaType.TEXT_PLAIN)
                        .content("hello"))
                .andExpect(status().isUnsupportedMediaType());
    }

    // ---------- normal (non-demo) mode ----------

    @Test
    void configReportsNormalMode() throws Exception {
        mvc.perform(get("/api/auth/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demo").value(false))
                .andExpect(jsonPath("$.registration").value(true));
    }

    @Test
    void demoSignInDoesNotExistOutsideDemoMode() throws Exception {
        mvc.perform(post("/api/auth/demo-login").with(csrf()))
                .andExpect(status().isNotFound());
    }
}
