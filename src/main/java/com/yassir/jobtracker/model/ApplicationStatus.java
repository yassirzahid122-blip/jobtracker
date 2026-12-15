package com.yassir.jobtracker.model;

public enum ApplicationStatus {
    APPLIED,
    INTERVIEW,
    OFFER,
    ACCEPTED,
    REJECTED,
    NO_RESPONSE,
    WITHDRAWN;

    /** Statuses where the application is still waiting on the company. */
    public boolean isActive() {
        return this == APPLIED || this == INTERVIEW || this == OFFER;
    }
}
