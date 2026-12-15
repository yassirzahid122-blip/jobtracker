package com.yassir.jobtracker.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Password guessing is cut off after the limit (3 per minute here). */
@SpringBootTest(properties = "jobtracker.rate-limit.auth-requests-per-minute=3")
@AutoConfigureMockMvc
class RateLimitIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void tooManySignInAttemptsAreRejected() throws Exception {
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/login").with(csrf())
                            .param("username", "nobody").param("password", "wrong-password"))
                    .andExpect(status().isUnauthorized());
        }

        mvc.perform(post("/login").with(csrf())
                        .param("username", "nobody").param("password", "wrong-password"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "60"))
                .andExpect(jsonPath("$.message").value("Too many attempts. Please wait a minute and try again."));

        // other pages are not affected
        mvc.perform(get("/api/auth/csrf"))
                .andExpect(status().isOk());
    }
}
