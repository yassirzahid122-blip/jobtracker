package com.yassir.jobtracker.config;

import com.yassir.jobtracker.security.AuthRateLimitFilter;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Session-based login for the single-page frontend.
 *
 * - Pages are protected: visiting "/" without a session redirects to /login.html.
 * - The REST API answers 401 instead of redirecting, so the JavaScript can react.
 * - CSRF protection stays on; the frontend fetches a token from /api/auth/csrf.
 * - Sign-in, sign-up and demo requests are rate-limited per IP address.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            @Value("${jobtracker.rate-limit.auth-requests-per-minute:10}") int authRequestsPerMinute)
            throws Exception {

        RequestMatcher apiRequests = request ->
                request.getRequestURI().startsWith(request.getContextPath() + "/api/");

        http
            // Not a Spring bean on purpose, so it only runs inside the security chain
            .addFilterBefore(new AuthRateLimitFilter(authRequestsPerMinute), CsrfFilter.class)

            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/login.html", "/css/**", "/js/**", "/favicon.ico", "/error").permitAll()
                .requestMatchers("/api/auth/csrf", "/api/auth/register", "/api/auth/config",
                        "/api/auth/demo-login").permitAll()
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .anyRequest().authenticated())

            .formLogin(form -> form
                .loginPage("/login.html")
                .loginProcessingUrl("/login")
                .successHandler((request, response, authentication) ->
                        response.setStatus(HttpServletResponse.SC_OK))
                .failureHandler((request, response, exception) ->
                        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED))
                .permitAll())

            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessHandler((request, response, authentication) ->
                        response.setStatus(HttpServletResponse.SC_OK)))

            // Not signed in: the API answers 401, pages redirect to the login page
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    if (apiRequests.matches(request)) {
                        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    } else {
                        response.sendRedirect(request.getContextPath() + "/login.html");
                    }
                }));

        return http.build();
    }
}
