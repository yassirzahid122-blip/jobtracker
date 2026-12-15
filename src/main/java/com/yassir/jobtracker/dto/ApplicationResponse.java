package com.yassir.jobtracker.dto;

import com.yassir.jobtracker.model.ApplicationStatus;
import com.yassir.jobtracker.model.JobApplication;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** What the API returns for an application (never exposes the owning user). */
public record ApplicationResponse(
        Long id,
        String companyName,
        String jobTitle,
        String location,
        String jobUrl,
        LocalDate applicationDate,
        ApplicationStatus status,
        String notes,
        LocalDate followUpDate,
        LocalDateTime interviewDate,
        String contactName,
        String contactEmail,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {

    public static ApplicationResponse from(JobApplication application) {
        return new ApplicationResponse(
                application.getId(),
                application.getCompanyName(),
                application.getJobTitle(),
                application.getLocation(),
                application.getJobUrl(),
                application.getApplicationDate(),
                application.getStatus(),
                application.getNotes(),
                application.getFollowUpDate(),
                application.getInterviewDate(),
                application.getContactName(),
                application.getContactEmail(),
                application.getCreatedAt(),
                application.getUpdatedAt()
        );
    }
}
