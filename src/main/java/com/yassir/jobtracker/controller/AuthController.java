package com.yassir.jobtracker.controller;

import com.yassir.jobtracker.dto.RegisterRequest;
import com.yassir.jobtracker.dto.UserResponse;
import com.yassir.jobtracker.service.UserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication", description = "Accounts and session helpers")
public class AuthController {

    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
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
        return new UserResponse(userService.register(request).getUsername());
    }

    @GetMapping("/me")
    @Operation(summary = "Get the signed-in user")
    public UserResponse me(Principal principal) {
        return new UserResponse(principal.getName());
    }
}
