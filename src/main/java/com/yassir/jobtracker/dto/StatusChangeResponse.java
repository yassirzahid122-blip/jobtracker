package com.yassir.jobtracker.dto;

import com.yassir.jobtracker.model.ApplicationStatus;
import com.yassir.jobtracker.model.StatusChange;

import java.time.LocalDateTime;

public record StatusChangeResponse(
        ApplicationStatus fromStatus,
        ApplicationStatus toStatus,
        LocalDateTime changedAt
) {

    public static StatusChangeResponse from(StatusChange change) {
        return new StatusChangeResponse(
                change.getFromStatus(),
                change.getToStatus(),
                change.getChangedAt()
        );
    }
}
