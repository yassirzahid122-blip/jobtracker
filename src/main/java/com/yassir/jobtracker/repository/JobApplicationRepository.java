package com.yassir.jobtracker.repository;

import com.yassir.jobtracker.model.JobApplication;
import com.yassir.jobtracker.model.User;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface JobApplicationRepository
        extends JpaRepository<JobApplication, Long> {

    List<JobApplication> findByUserIdOrderByApplicationDateDescIdDesc(Long userId);

    Optional<JobApplication> findByIdAndUserId(Long id, Long userId);

    void deleteByUserId(Long userId);

    /** Gives applications created before accounts existed to the given user. */
    @Modifying
    @Query("update JobApplication a set a.user = :user where a.user is null")
    int assignUnownedApplicationsTo(@Param("user") User user);
}
