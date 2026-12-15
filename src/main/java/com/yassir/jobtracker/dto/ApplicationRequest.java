package com.yassir.jobtracker.dto;

import com.yassir.jobtracker.model.ApplicationStatus;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Data the client sends to create or update an application. */
public record ApplicationRequest(

        @NotBlank(message = "Company name is required")
        @Size(max = 255, message = "Company name must be at most 255 characters")
        String companyName,

        @NotBlank(message = "Job title is required")
        @Size(max = 255, message = "Job title must be at most 255 characters")
        String jobTitle,

        @Size(max = 255, message = "Location must be at most 255 characters")
        String location,

        // Only http(s) links are allowed, so a "javascript:" URL can never be stored
        @Size(max = 2048, message = "Job URL must be at most 2048 characters")
        @Pattern(regexp = "^$|^https?://\\S+$", flags = Pattern.Flag.CASE_INSENSITIVE,
                message = "Job URL must start with http:// or https://")
        String jobUrl,

        LocalDate applicationDate,

        @NotNull(message = "Status is required")
        ApplicationStatus status,

        @Size(max = 1000, message = "Notes must be at most 1000 characters")
        String notes,

        LocalDate followUpDate,

        LocalDateTime interviewDate,

        @Size(max = 100, message = "Contact name must be at most 100 characters")
        String contactName,

        @Email(message = "Contact email is not valid")
        @Size(max = 150, message = "Contact email must be at most 150 characters")
        String contactEmail
) {
}
