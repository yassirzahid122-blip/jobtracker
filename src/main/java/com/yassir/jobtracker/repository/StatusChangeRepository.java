package com.yassir.jobtracker.repository;

import com.yassir.jobtracker.model.StatusChange;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StatusChangeRepository extends JpaRepository<StatusChange, Long> {

    List<StatusChange> findByApplicationIdOrderByChangedAtAscIdAsc(Long applicationId);

    void deleteByApplicationId(Long applicationId);

    void deleteByApplicationUserId(Long userId);
}
