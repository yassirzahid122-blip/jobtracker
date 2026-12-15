package com.yassir.jobtracker;

import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.repository.JobApplicationRepository;
import com.yassir.jobtracker.repository.StatusChangeRepository;
import com.yassir.jobtracker.repository.UserRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Written by Claude Code; updated to sign in and send a CSRF token now that the API is secured. */
@SpringBootTest
@AutoConfigureMockMvc
class JobApplicationControllerTests {

    private static final String API = "/api/applications";
    private static final String USERNAME = "controller-tests-user";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JobApplicationRepository repository;

    @Autowired
    private StatusChangeRepository statusChangeRepository;

    @Autowired
    private UserRepository userRepository;

    @BeforeEach
    void clearDatabase() {
        statusChangeRepository.deleteAll();
        repository.deleteAll();
        if (!userRepository.existsByUsername(USERNAME)) {
            userRepository.save(new User(USERNAME, "not-used"));
        }
    }

    /** Every request runs as a signed-in user; changes also carry a CSRF token. */
    private MockHttpServletRequestBuilder signedIn(MockHttpServletRequestBuilder request) {
        return request.with(user(USERNAME)).with(csrf());
    }

    private String createApplication(String json) throws Exception {
        return mockMvc.perform(signedIn(post(API))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void createsAndListsApplicationWithDefaults() throws Exception {
        createApplication("""
                {"companyName":"Acme","jobTitle":"Developer","status":"APPLIED"}
                """);

        mockMvc.perform(signedIn(get(API)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].companyName").value("Acme"))
                .andExpect(jsonPath("$[0].applicationDate").isNotEmpty())
                .andExpect(jsonPath("$[0].followUpDate").isNotEmpty());
    }

    @Test
    void listsNewestApplicationsFirst() throws Exception {
        createApplication("""
                {"companyName":"Old","jobTitle":"Dev","status":"APPLIED","applicationDate":"2026-01-01"}
                """);
        createApplication("""
                {"companyName":"New","jobTitle":"Dev","status":"APPLIED","applicationDate":"2026-06-01"}
                """);

        mockMvc.perform(signedIn(get(API)))
                .andExpect(jsonPath("$[0].companyName").value("New"))
                .andExpect(jsonPath("$[1].companyName").value("Old"));
    }

    @Test
    void rejectsMissingFieldsWithReadableErrors() throws Exception {
        mockMvc.perform(signedIn(post(API))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"companyName":"","jobTitle":"Dev","status":null}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.companyName").value("Company name is required"))
                .andExpect(jsonPath("$.errors.status").value("Status is required"));
    }

    @Test
    void rejectsJavascriptUrls() throws Exception {
        mockMvc.perform(signedIn(post(API))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"companyName":"Acme","jobTitle":"Dev","status":"APPLIED","jobUrl":"javascript:alert(1)"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.jobUrl").exists());
    }

    @Test
    void rejectsTooLongNotes() throws Exception {
        String notes = "x".repeat(1001);
        mockMvc.perform(signedIn(post(API))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"companyName\":\"Acme\",\"jobTitle\":\"Dev\",\"status\":\"APPLIED\",\"notes\":\"" + notes + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.notes").exists());
    }

    @Test
    void updatesAndDeletesApplication() throws Exception {
        String created = createApplication("""
                {"companyName":"Acme","jobTitle":"Dev","status":"APPLIED"}
                """);
        String id = created.replaceAll(".*\"id\":(\\d+).*", "$1");

        mockMvc.perform(signedIn(put(API + "/" + id))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"companyName":"Acme","jobTitle":"Dev","status":"INTERVIEW","jobUrl":"https://acme.com/jobs/1"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INTERVIEW"));

        mockMvc.perform(signedIn(delete(API + "/" + id)))
                .andExpect(status().isNoContent());

        mockMvc.perform(signedIn(get(API + "/" + id)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Application not found"));
    }
}
