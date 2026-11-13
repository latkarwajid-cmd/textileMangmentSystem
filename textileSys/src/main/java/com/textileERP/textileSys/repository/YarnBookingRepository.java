package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.YarnBooking;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface YarnBookingRepository extends JpaRepository<YarnBooking, Long> {
    boolean existsByBookingNoIgnoreCase(String bookingNo);
    Optional<YarnBooking> findByBookingNoIgnoreCase(String bookingNo);
}
