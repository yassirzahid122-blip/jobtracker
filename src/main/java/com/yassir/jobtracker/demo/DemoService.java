package com.yassir.jobtracker.demo;

import com.yassir.jobtracker.dto.ApplicationRequest;
import com.yassir.jobtracker.dto.ApplicationResponse;
import com.yassir.jobtracker.model.ApplicationStatus;
import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.repository.JobApplicationRepository;
import com.yassir.jobtracker.repository.StatusChangeRepository;
import com.yassir.jobtracker.repository.UserRepository;
import com.yassir.jobtracker.service.JobApplicationService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

/**
 * Demo mode: every visitor who clicks "Try the demo" gets a private sandbox account
 * ("demo-xxxxxx") filled with made-up applications. Sandboxes are deleted after
 * {@code jobtracker.demo.sandbox-lifetime}, and there are never more than
 * {@code jobtracker.demo.max-sandboxes} at once (the oldest go first).
 */
@Service
@Profile("demo")
public class DemoService {

    static final String SANDBOX_PREFIX = "demo-";

    private static final Logger log = LoggerFactory.getLogger(DemoService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final JobApplicationRepository applicationRepository;
    private final StatusChangeRepository statusChangeRepository;
    private final JobApplicationService applicationService;
    private final PasswordEncoder passwordEncoder;
    private final Duration sandboxLifetime;
    private final int maxSandboxes;

    public DemoService(UserRepository userRepository,
                       JobApplicationRepository applicationRepository,
                       StatusChangeRepository statusChangeRepository,
                       JobApplicationService applicationService,
                       PasswordEncoder passwordEncoder,
                       @Value("${jobtracker.demo.sandbox-lifetime:2h}") Duration sandboxLifetime,
                       @Value("${jobtracker.demo.max-sandboxes:300}") int maxSandboxes) {
        this.userRepository = userRepository;
        this.applicationRepository = applicationRepository;
        this.statusChangeRepository = statusChangeRepository;
        this.applicationService = applicationService;
        this.passwordEncoder = passwordEncoder;
        this.sandboxLifetime = sandboxLifetime;
        this.maxSandboxes = maxSandboxes;
    }

    /** Creates a new sandbox account with sample data and returns it. */
    @Transactional
    public User createSandbox() {
        deleteExpiredSandboxes();
        makeRoomForOneMore();

        String username = SANDBOX_PREFIX + HexFormat.of().formatHex(randomBytes(3));

        // Nobody knows this password: sandboxes can only be opened with the demo button.
        String unusablePassword = passwordEncoder.encode(UUID.randomUUID().toString());
        User user = userRepository.save(new User(username, unusablePassword));

        addSampleApplications(username);
        return user;
    }

    /** Runs every 10 minutes; also called before each new sandbox. */
    @Scheduled(fixedDelayString = "PT10M", initialDelayString = "PT10M")
    @Transactional
    public void deleteExpiredSandboxes() {
        LocalDateTime cutoff = LocalDateTime.now().minus(sandboxLifetime);
        List<User> expired = userRepository.findByUsernameStartingWithAndCreatedAtBefore(SANDBOX_PREFIX, cutoff);
        expired.forEach(this::deleteSandbox);
        if (!expired.isEmpty()) {
            log.info("Deleted {} expired demo sandbox(es)", expired.size());
        }
    }

    private void makeRoomForOneMore() {
        long tooMany = userRepository.countByUsernameStartingWith(SANDBOX_PREFIX) - maxSandboxes + 1;
        if (tooMany > 0) {
            userRepository.findByUsernameStartingWithOrderByCreatedAtAsc(SANDBOX_PREFIX)
                    .stream()
                    .limit(tooMany)
                    .forEach(this::deleteSandbox);
        }
    }

    private void deleteSandbox(User user) {
        statusChangeRepository.deleteByApplicationUserId(user.getId());
        applicationRepository.deleteByUserId(user.getId());
        userRepository.delete(user);
    }

    // ---------- sample data (dates are relative to today, so the demo never looks old) ----------

    private void addSampleApplications(String username) {
        LocalDate today = LocalDate.now();

        add(username, "Medina Digital", "IT Analyst", "Marrakech", "it-analyst",
                today.minusDays(45), ApplicationStatus.NO_RESPONSE, null, null);
        add(username, "Orbit Analytics", "Data Engineer", "Casablanca", "data-engineer",
                today.minusDays(30), ApplicationStatus.REJECTED, null, null);
        add(username, "Harbor Fintech", "Software Engineer", "Casablanca", "software-engineer",
                today.minusDays(12), ApplicationStatus.APPLIED, today.minusDays(5), null);
        add(username, "Atlas Cloud", "Backend Engineer", "Rabat", "backend-engineer",
                today.minusDays(9), ApplicationStatus.OFFER, null,
                "Offer received, answer within a week");
        add(username, "Cedar Systems", "Full Stack Developer", "Remote", "full-stack",
                today.minusDays(4), ApplicationStatus.APPLIED, null, null);
        add(username, "Bluepeak Software", "Java Developer", null, null,
                today, ApplicationStatus.APPLIED, null, null);

        // One application that moved to Interview, so "View" shows a status timeline
        ApplicationRequest northwind = new ApplicationRequest(
                "Northwind Labs", "Junior Developer", "Casablanca",
                "https://example.com/jobs/junior-developer",
                today.minusDays(20), ApplicationStatus.APPLIED,
                "Technical interview went well", today.minusDays(3), null,
                "Alex Martin", "alex.martin@example.com");
        ApplicationResponse created = applicationService.createApplication(username, northwind);
        applicationService.updateApplication(username, created.id(), new ApplicationRequest(
                northwind.companyName(), northwind.jobTitle(), northwind.location(), northwind.jobUrl(),
                northwind.applicationDate(), ApplicationStatus.INTERVIEW, northwind.notes(),
                northwind.followUpDate(), today.plusDays(2).atTime(10, 0),
                northwind.contactName(), northwind.contactEmail()));
    }

    private void add(String username, String company, String title, String location, String urlSlug,
                     LocalDate applied, ApplicationStatus status, LocalDate followUp, String notes) {
        applicationService.createApplication(username, new ApplicationRequest(
                company, title, location,
                urlSlug == null ? null : "https://example.com/jobs/" + urlSlug,
                applied, status, notes, followUp, null, null, null));
    }

    private static byte[] randomBytes(int count) {
        byte[] bytes = new byte[count];
        RANDOM.nextBytes(bytes);
        return bytes;
    }
}
