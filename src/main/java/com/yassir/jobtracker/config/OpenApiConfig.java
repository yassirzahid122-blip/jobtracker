package com.yassir.jobtracker.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** API documentation, served at /swagger-ui.html */
@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI jobTrackerOpenApi() {
        return new OpenAPI().info(new Info()
                .title("JobTracker API")
                .version("1.0")
                .description("REST API for tracking job applications. "
                        + "Sign in through the web app first: the API uses the session cookie "
                        + "and a CSRF token (GET /api/auth/csrf) for requests that change data.")
                .contact(new Contact().name("Yassir Zahid")));
    }
}
