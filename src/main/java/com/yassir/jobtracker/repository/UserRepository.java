package com.yassir.jobtracker.repository;

import com.yassir.jobtracker.model.User;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    boolean existsByUsername(String username);

    // ---- demo sandboxes (usernames start with "demo-") ----

    List<User> findByUsernameStartingWithAndCreatedAtBefore(String prefix, LocalDateTime before);

    List<User> findByUsernameStartingWithOrderByCreatedAtAsc(String prefix);

    long countByUsernameStartingWith(String prefix);
}
