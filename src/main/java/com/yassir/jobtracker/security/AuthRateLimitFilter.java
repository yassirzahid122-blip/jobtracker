package com.yassir.jobtracker.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Slows down password guessing and sign-up spam: each IP address may send at most
 * {@code limit} sign-in, sign-up or demo requests per minute. Extra requests get
 * HTTP 429 with a JSON message the frontend shows.
 *
 * In-memory (one app instance), which is enough for this project.
 */
public class AuthRateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MILLIS = 60_000;
    private static final int MAX_TRACKED_ADDRESSES = 10_000;

    private static final Set<String> LIMITED_PATHS =
            Set.of("/login", "/api/auth/register", "/api/auth/demo-login");

    private final int limit;
    private final LongSupplier clock;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    public AuthRateLimitFilter(int limit) {
        this(limit, System::currentTimeMillis);
    }

    AuthRateLimitFilter(int limit, LongSupplier clock) {
        this.limit = limit;
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !"POST".equals(request.getMethod()) || !LIMITED_PATHS.contains(path);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (tryAcquire(request.getRemoteAddr())) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(429);
        response.setHeader("Retry-After", "60");
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(
                "{\"status\":429,\"message\":\"Too many attempts. Please wait a minute and try again.\",\"errors\":{}}");
    }

    boolean tryAcquire(String address) {
        long now = clock.getAsLong();
        if (windows.size() > MAX_TRACKED_ADDRESSES) {
            windows.values().removeIf(w -> now - w.start >= WINDOW_MILLIS);
        }
        Window window = windows.compute(address, (key, current) ->
                current == null || now - current.start >= WINDOW_MILLIS
                        ? new Window(now)
                        : current.increment());
        return window.count <= limit;
    }

    private static final class Window {
        final long start;
        int count = 1;

        Window(long start) {
            this.start = start;
        }

        Window increment() {
            count++;
            return this;
        }
    }
}
