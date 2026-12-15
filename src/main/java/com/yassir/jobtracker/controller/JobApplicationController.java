package com.yassir.jobtracker.controller;

import com.yassir.jobtracker.dto.ApplicationRequest;
import com.yassir.jobtracker.dto.ApplicationResponse;
import com.yassir.jobtracker.dto.StatusChangeResponse;
import com.yassir.jobtracker.service.JobApplicationService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/applications")
@Tag(name = "Applications", description = "Your job applications")
public class JobApplicationController {

    private final JobApplicationService service;

    public JobApplicationController(JobApplicationService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "List all your applications, newest first")
    public List<ApplicationResponse> getAllApplications(Principal principal) {
        return service.getAllApplications(principal.getName());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get one application")
    public ApplicationResponse getApplication(Principal principal, @PathVariable Long id) {
        return service.getApplication(principal.getName(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add an application")
    public ApplicationResponse createApplication(
            Principal principal,
            @Valid @RequestBody ApplicationRequest request) {
        return service.createApplication(principal.getName(), request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update an application")
    public ApplicationResponse updateApplication(
            Principal principal,
            @PathVariable Long id,
            @Valid @RequestBody ApplicationRequest request) {
        return service.updateApplication(principal.getName(), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete an application")
    public void deleteApplication(Principal principal, @PathVariable Long id) {
        service.deleteApplication(principal.getName(), id);
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Status timeline of an application")
    public List<StatusChangeResponse> getHistory(Principal principal, @PathVariable Long id) {
        return service.getHistory(principal.getName(), id);
    }

    @GetMapping("/export")
    @Operation(summary = "Download all your applications as a CSV file")
    public ResponseEntity<String> exportCsv(Principal principal) {
        // The BOM makes Excel open the file as UTF-8 (accents, Arabic, etc.)
        String csv = "\uFEFF" + service.exportCsv(principal.getName());

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"job-applications.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }
}
