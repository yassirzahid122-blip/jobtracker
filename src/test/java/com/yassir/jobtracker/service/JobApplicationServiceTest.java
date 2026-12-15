package com.yassir.jobtracker.service;

import com.yassir.jobtracker.dto.ApplicationRequest;
import com.yassir.jobtracker.dto.ApplicationResponse;
import com.yassir.jobtracker.model.ApplicationStatus;
import com.yassir.jobtracker.model.JobApplication;
import com.yassir.jobtracker.model.StatusChange;
import com.yassir.jobtracker.model.User;
import com.yassir.jobtracker.repository.JobApplicationRepository;
import com.yassir.jobtracker.repository.StatusChangeRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JobApplicationServiceTest {

    @Mock
    private JobApplicationRepository repository;

    @Mock
    private StatusChangeRepository statusChangeRepository;

    @Mock
    private UserService userService;

    @InjectMocks
    private JobApplicationService service;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User("yassir", "hash");
        user.setId(1L);
        lenient().when(userService.getByUsername("yassir")).thenReturn(user);
    }

    private static ApplicationRequest request(ApplicationStatus status, LocalDate applied, LocalDate followUp) {
        return new ApplicationRequest(
                "  Northwind Labs  ", "Junior Developer", "", null,
                applied, status, "", followUp, null, null, null);
    }

    @Test
    void createSetsDefaultFollowUpAndRecordsFirstStatus() {
        when(repository.save(any(JobApplication.class))).thenAnswer(invocation -> {
            JobApplication saved = invocation.getArgument(0);
            saved.setId(10L);
            return saved;
        });

        ApplicationResponse response = service.createApplication("yassir",
                request(ApplicationStatus.APPLIED, LocalDate.of(2026, 12, 1), null));

        assertThat(response.id()).isEqualTo(10L);
        assertThat(response.companyName()).isEqualTo("Northwind Labs");          // trimmed
        assertThat(response.location()).isNull();                     // blank -> null
        assertThat(response.followUpDate()).isEqualTo(LocalDate.of(2026, 12, 8));

        ArgumentCaptor<StatusChange> change = ArgumentCaptor.forClass(StatusChange.class);
        verify(statusChangeRepository).save(change.capture());
        assertThat(change.getValue().getFromStatus()).isNull();
        assertThat(change.getValue().getToStatus()).isEqualTo(ApplicationStatus.APPLIED);
    }

    @Test
    void createKeepsFollowUpEmptyForClosedApplications() {
        when(repository.save(any(JobApplication.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ApplicationResponse response = service.createApplication("yassir",
                request(ApplicationStatus.REJECTED, LocalDate.of(2026, 12, 1), null));

        assertThat(response.followUpDate()).isNull();
    }

    @Test
    void updateRecordsStatusChange() {
        JobApplication existing = new JobApplication();
        existing.setId(5L);
        existing.setStatus(ApplicationStatus.APPLIED);

        when(repository.findByIdAndUserId(5L, 1L)).thenReturn(Optional.of(existing));
        when(repository.save(existing)).thenReturn(existing);

        service.updateApplication("yassir", 5L,
                request(ApplicationStatus.INTERVIEW, LocalDate.of(2026, 12, 1), null));

        ArgumentCaptor<StatusChange> change = ArgumentCaptor.forClass(StatusChange.class);
        verify(statusChangeRepository).save(change.capture());
        assertThat(change.getValue().getFromStatus()).isEqualTo(ApplicationStatus.APPLIED);
        assertThat(change.getValue().getToStatus()).isEqualTo(ApplicationStatus.INTERVIEW);
    }

    @Test
    void updateWithoutStatusChangeAddsNoHistory() {
        JobApplication existing = new JobApplication();
        existing.setId(5L);
        existing.setStatus(ApplicationStatus.APPLIED);

        when(repository.findByIdAndUserId(5L, 1L)).thenReturn(Optional.of(existing));
        when(repository.save(existing)).thenReturn(existing);

        service.updateApplication("yassir", 5L,
                request(ApplicationStatus.APPLIED, LocalDate.of(2026, 12, 1), null));

        verify(statusChangeRepository, never()).save(any());
    }

    @Test
    void cannotReadSomeoneElsesApplication() {
        when(repository.findByIdAndUserId(99L, 1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getApplication("yassir", 99L))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void csvCellsAreQuotedAndFormulasNeutralised() {
        assertThat(JobApplicationService.csvCell(null)).isEmpty();
        assertThat(JobApplicationService.csvCell("Acme, Inc")).isEqualTo("\"Acme, Inc\"");
        assertThat(JobApplicationService.csvCell("He said \"hi\"")).isEqualTo("\"He said \"\"hi\"\"\"");
        assertThat(JobApplicationService.csvCell("=SUM(A1)")).isEqualTo("\"'=SUM(A1)\"");
    }
}
