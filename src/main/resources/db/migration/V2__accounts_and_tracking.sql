-- User accounts
CREATE TABLE users (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    username      VARCHAR(50)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    created_at    DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_users_username UNIQUE (username)
);

-- Status was a MySQL ENUM; a VARCHAR lets us add new statuses safely.
UPDATE job_applications SET status = 'APPLIED' WHERE status IS NULL;
ALTER TABLE job_applications MODIFY COLUMN status VARCHAR(30) NOT NULL;
ALTER TABLE job_applications MODIFY COLUMN job_url VARCHAR(2048);

-- New tracking fields
ALTER TABLE job_applications ADD COLUMN follow_up_date DATE;
ALTER TABLE job_applications ADD COLUMN interview_date DATETIME(6);
ALTER TABLE job_applications ADD COLUMN contact_name VARCHAR(100);
ALTER TABLE job_applications ADD COLUMN contact_email VARCHAR(150);
ALTER TABLE job_applications ADD COLUMN created_at DATETIME(6);
ALTER TABLE job_applications ADD COLUMN updated_at DATETIME(6);

-- Owner (existing rows are given to the first account that registers)
ALTER TABLE job_applications ADD COLUMN user_id BIGINT;
ALTER TABLE job_applications
    ADD CONSTRAINT fk_job_applications_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;

-- Status timeline
CREATE TABLE status_changes (
    id             BIGINT      NOT NULL AUTO_INCREMENT,
    application_id BIGINT      NOT NULL,
    from_status    VARCHAR(30),
    to_status      VARCHAR(30) NOT NULL,
    changed_at     DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_status_changes_application
        FOREIGN KEY (application_id) REFERENCES job_applications (id) ON DELETE CASCADE
);

-- Starting point for the timeline of applications that already exist
INSERT INTO status_changes (application_id, from_status, to_status, changed_at)
SELECT id, NULL, status, COALESCE(application_date, CURRENT_DATE)
FROM job_applications;
