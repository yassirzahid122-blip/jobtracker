package com.yassir.jobtracker.security;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class AuthRateLimitFilterTest {

    private final AtomicLong now = new AtomicLong(1_000_000);
    private final AuthRateLimitFilter filter = new AuthRateLimitFilter(3, now::get);

    @Test
    void allowsUpToTheLimitPerMinute() {
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
        assertThat(filter.tryAcquire("1.2.3.4")).isFalse();
    }

    @Test
    void allowsAgainAfterAMinute() {
        for (int i = 0; i < 4; i++) {
            filter.tryAcquire("1.2.3.4");
        }
        now.addAndGet(60_000);
        assertThat(filter.tryAcquire("1.2.3.4")).isTrue();
    }

    @Test
    void eachAddressHasItsOwnLimit() {
        for (int i = 0; i < 4; i++) {
            filter.tryAcquire("1.2.3.4");
        }
        assertThat(filter.tryAcquire("5.6.7.8")).isTrue();
    }
}
