package com.yassir.jobtracker.demo;

import com.yassir.jobtracker.repository.JobApplicationRepository;
import com.yassir.jobtracker.repository.UserRepository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The app started with the "demo" profile, as on a public demo server. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("demo")
class DemoModeTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private DemoService demoService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JobApplicationRepository applicationRepository;

    @Autowired
    private JdbcTemplate jdbc;

    /** Clicks "Try the demo" and returns the signed-in session. */
    private MockHttpSession startDemo() throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/demo-login").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username", startsWith("demo-")))
                .andReturn();
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    @Test
    void configTellsTheSignInPageToShowTheDemo() throws Exception {
        mvc.perform(get("/api/auth/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demo").value(true))
                .andExpect(jsonPath("$.registration").value(false))
                .andExpect(jsonPath("$.sandboxLifetimeMinutes").value(120));
    }

    @Test
    void tryTheDemoSignsInToASandboxWithSampleData() throws Exception {
        MockHttpSession session = startDemo();

        mvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username", startsWith("demo-")));

        MvcResult list = mvc.perform(get("/api/applications").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(7)))
                .andReturn();

        // the Northwind application moved to Interview, so it has a 2-step timeline
        String body = list.getResponse().getContentAsString();
        String id = body.replaceAll("(?s).*\"id\":(\\d+),\"companyName\":\"Northwind Labs\".*", "$1");
        mvc.perform(get("/api/applications/" + id + "/history").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[1].toStatus").value("INTERVIEW"));
    }

    @Test
    void eachVisitorGetsTheirOwnSandbox() throws Exception {
        MockHttpSession first = startDemo();
        MockHttpSession second = startDemo();

        String body = mvc.perform(get("/api/applications").session(first))
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll("(?s)^\\[\\{\"id\":(\\d+).*", "$1");

        // the first visitor deletes something...
        mvc.perform(delete("/api/applications/" + id).session(first).with(csrf()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/applications").session(first))
                .andExpect(jsonPath("$", hasSize(6)));

        // ...the second visitor doesn't see it, and can't touch the first one's data
        mvc.perform(get("/api/applications").session(second))
                .andExpect(jsonPath("$", hasSize(7)));
        String firstsOtherId = mvc.perform(get("/api/applications").session(first))
                .andReturn().getResponse().getContentAsString()
                .replaceAll("(?s)^\\[\\{\"id\":(\\d+).*", "$1");
        mvc.perform(get("/api/applications/" + firstsOtherId).session(second))
                .andExpect(status().isNotFound());
    }

    @Test
    void signUpIsTurnedOff() throws Exception {
        mvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"someone\",\"password\":\"password123\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", startsWith("Sign-up is turned off")));
    }

    @Test
    void oldSandboxesAreDeletedWithTheirData() throws Exception {
        MockHttpSession session = startDemo();
        String username = mvc.perform(get("/api/auth/me").session(session))
                .andReturn().getResponse().getContentAsString()
                .replaceAll(".*\"username\":\"([^\"]+)\".*", "$1");
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();

        // pretend it was created 3 hours ago (the lifetime is 2 hours)
        jdbc.update("UPDATE users SET created_at = DATEADD('HOUR', -3, CURRENT_TIMESTAMP) WHERE id = ?", userId);

        demoService.deleteExpiredSandboxes();

        assertThat(userRepository.findById(userId)).isEmpty();
        assertThat(applicationRepository.findByUserIdOrderByApplicationDateDescIdDesc(userId)).isEmpty();
        mvc.perform(get("/api/applications").session(session))
                .andExpect(status().isUnauthorized());
    }
}
