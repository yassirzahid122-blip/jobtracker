package com.yassir.jobtracker.controller;

import com.yassir.jobtracker.dto.RegisterRequest;
import com.yassir.jobtracker.dto.UserResponse;
import com.yassir.jobtracker.service.UserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "Accounts and session helpers")
public class AuthController {

    private final UserService userService;
    private final boolean demoMode;
    private final Duration sandboxLifetime;
    private final String sourceUrl;

    public AuthController(UserService userService,
                          @Value("${jobtracker.demo.enabled:false}") boolean demoMode,
                          @Value("${jobtracker.demo.sandbox-lifetime:2h}") Duration sandboxLifetime,
                          @Value("${jobtracker.demo.source-url:}") String sourceUrl) {
        this.userService = userService;
        this.demoMode = demoMode;
        this.sandboxLifetime = sandboxLifetime;
        this.sourceUrl = sourceUrl;
    }

    @GetMapping("/config")
    @Operation(summary = "What the sign-in page should offer (demo button, sign-up)")
    public Map<String, Object> config() {
        return Map.of(
                "demo", demoMode,
                "registration", !demoMode,
                "sandboxLifetimeMinutes", sandboxLifetime.toMinutes(),
                "sourceUrl", sourceUrl
        );
    }

    @GetMapping("/csrf")
    @Operation(summary = "Get a CSRF token to send with POST, PUT and DELETE requests")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of(
                "headerName", token.getHeaderName(),
                "token", token.getToken()
        );
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create an account")
    public UserResponse register(@Valid @RequestBody RegisterRequest request) {
        if (demoMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Sign-up is turned off in the demo. Use \"Try the demo\" instead.");
        }
        return new UserResponse(userService.register(request).getUsername());
    }

    @GetMapping("/me")
    @Operation(summary = "Get the signed-in user")
    public UserResponse me(Principal principal) {
        return new UserResponse(principal.getName());
    }
}
