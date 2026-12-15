package com.yassir.jobtracker.service;

import com.yassir.jobtracker.dto.ApplicationRequest;
import com.yassir.jobtracker.dto.ApplicationResponse;
import com.yassir.jobtracker.dto.StatusChangeResponse;
import com.yassir.jobtracker.model.ApplicationStatus;
import com.yassir.jobtracker.model.JobApplication;
import com.yassir.jobtracker.model.StatusChange;
import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.repository.JobApplicationRepository;
import com.yassir.jobtracker.repository.StatusChangeRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@Service
@Transactional
public class JobApplicationService {

    /** Default number of days before a follow-up is due. */
    static final int DEFAULT_FOLLOW_UP_DAYS = 7;

    private final JobApplicationRepository repository;
    private final StatusChangeRepository statusChangeRepository;
    private final UserService userService;

    public JobApplicationService(JobApplicationRepository repository,
                                 StatusChangeRepository statusChangeRepository,
                                 UserService userService) {
        this.repository = repository;
        this.statusChangeRepository = statusChangeRepository;
        this.userService = userService;
    }

    @Transactional(readOnly = true)
    public List<ApplicationResponse> getAllApplications(String username) {
        User user = userService.getByUsername(username);
        return repository.findByUserIdOrderByApplicationDateDescIdDesc(user.getId())
                .stream()
                .map(ApplicationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public ApplicationResponse getApplication(String username, Long id) {
        return ApplicationResponse.from(findOwned(username, id));
    }

    public ApplicationResponse createApplication(String username, ApplicationRequest request) {
        User user = userService.getByUsername(username);

        JobApplication application = new JobApplication();
        application.setUser(user);
        copyFields(request, application);

        if (application.getApplicationDate() == null) {
            application.setApplicationDate(LocalDate.now());
        }
        if (application.getFollowUpDate() == null && application.getStatus().isActive()) {
            application.setFollowUpDate(
                    application.getApplicationDate().plusDays(DEFAULT_FOLLOW_UP_DAYS));
        }

        JobApplication saved = repository.save(application);
        statusChangeRepository.save(new StatusChange(saved, null, saved.getStatus()));

        return ApplicationResponse.from(saved);
    }

    public ApplicationResponse updateApplication(String username, Long id, ApplicationRequest request) {
        JobApplication existing = findOwned(username, id);
        ApplicationStatus oldStatus = existing.getStatus();

        copyFields(request, existing);
        if (existing.getApplicationDate() == null) {
            existing.setApplicationDate(LocalDate.now());
        }

        JobApplication saved = repository.save(existing);

        if (oldStatus != saved.getStatus()) {
            statusChangeRepository.save(new StatusChange(saved, oldStatus, saved.getStatus()));
        }

        return ApplicationResponse.from(saved);
    }

    public void deleteApplication(String username, Long id) {
        JobApplication application = findOwned(username, id);
        statusChangeRepository.deleteByApplicationId(application.getId());
        repository.delete(application);
    }

    @Transactional(readOnly = true)
    public List<StatusChangeResponse> getHistory(String username, Long id) {
        JobApplication application = findOwned(username, id);
        return statusChangeRepository
                .findByApplicationIdOrderByChangedAtAscIdAsc(application.getId())
                .stream()
                .map(StatusChangeResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public String exportCsv(String username) {
        StringBuilder csv = new StringBuilder();
        csv.append("Company,Job Title,Location,Application Date,Status,Follow-up Date,")
           .append("Interview Date,Contact Name,Contact Email,Job URL,Notes\n");

        for (ApplicationResponse app : getAllApplications(username)) {
            csv.append(String.join(",",
                    csvCell(app.companyName()),
                    csvCell(app.jobTitle()),
                    csvCell(app.location()),
                    csvCell(app.applicationDate()),
                    csvCell(app.status()),
                    csvCell(app.followUpDate()),
                    csvCell(app.interviewDate()),
                    csvCell(app.contactName()),
                    csvCell(app.contactEmail()),
                    csvCell(app.jobUrl()),
                    csvCell(app.notes())
            )).append('\n');
        }
        return csv.toString();
    }

    // ---------- helpers ----------

    private JobApplication findOwned(String username, Long id) {
        User user = userService.getByUsername(username);
        return repository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Application not found"));
    }

    private static void copyFields(ApplicationRequest request, JobApplication target) {
        target.setCompanyName(request.companyName().trim());
        target.setJobTitle(request.jobTitle().trim());
        target.setLocation(blankToNull(request.location()));
        target.setJobUrl(blankToNull(request.jobUrl()));
        target.setApplicationDate(request.applicationDate());
        target.setStatus(request.status());
        target.setNotes(blankToNull(request.notes()));
        target.setFollowUpDate(request.followUpDate());
        target.setInterviewDate(request.interviewDate());
        target.setContactName(blankToNull(request.contactName()));
        target.setContactEmail(blankToNull(request.contactEmail()));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /** Quotes a value for CSV and neutralises spreadsheet formulas. */
    static String csvCell(Object value) {
        if (value == null) {
            return "";
        }
        String text = value.toString();
        if (!text.isEmpty() && "=+-@".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
