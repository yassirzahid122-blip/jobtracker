package com.yassir.jobtracker.demo;

import com.yassir.jobtracker.dto.UserResponse;
import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.service.UserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Profile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Only in demo mode: signs the visitor in to a brand-new sandbox account. */
@RestController
@Profile("demo")
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "Accounts and session helpers")
public class DemoController {

    private final DemoService demoService;
    private final UserService userService;

    private final SecurityContextRepository securityContextRepository = new HttpSessionSecurityContextRepository();
    private final CsrfTokenRepository csrfTokenRepository = new HttpSessionCsrfTokenRepository();

    public DemoController(DemoService demoService, UserService userService) {
        this.demoService = demoService;
        this.userService = userService;
    }

    @PostMapping("/demo-login")
    @Operation(summary = "Demo only: create a sandbox with sample data and sign in to it")
    public UserResponse demoLogin(HttpServletRequest request, HttpServletResponse response) {
        User sandbox = demoService.createSandbox();
        UserDetails details = userService.loadUserByUsername(sandbox.getUsername());

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                details, null, details.getAuthorities()));
        SecurityContextHolder.setContext(context);

        // Same protections as the normal sign-in: new session id and a new CSRF token
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        securityContextRepository.saveContext(context, request, response);
        csrfTokenRepository.saveToken(null, request, response);

        return new UserResponse(sandbox.getUsername());
    }
}
