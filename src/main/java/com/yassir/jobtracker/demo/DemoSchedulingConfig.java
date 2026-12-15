package com.yassir.jobtracker.demo;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Turns on the periodic clean-up of old demo sandboxes (demo mode only). */
@Configuration
@Profile("demo")
@EnableScheduling
public class DemoSchedulingConfig {
}
