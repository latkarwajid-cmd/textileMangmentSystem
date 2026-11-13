package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.YarnBookingDto;
import com.textileERP.textileSys.model.*;
import com.textileERP.textileSys.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class YarnBookingService {

    private static final Set<String> STATUSES = Set.of("BOOKED", "PARTIAL", "RECEIVED", "CANCELLED");

    private final YarnBookingRepository bookingRepository;
    private final PartiesRepository partiesRepository;
    private final YarnCountRepository countRepository;
    private final TickitsRepository tickitsRepository;
    private final YarnInwardRepository inwardRepository;

    public YarnBookingService(
            YarnBookingRepository bookingRepository,
            PartiesRepository partiesRepository,
            YarnCountRepository countRepository,
            TickitsRepository tickitsRepository,
            YarnInwardRepository inwardRepository) {
        this.bookingRepository = bookingRepository;
        this.partiesRepository = partiesRepository;
        this.countRepository = countRepository;
        this.tickitsRepository = tickitsRepository;
        this.inwardRepository = inwardRepository;
    }

    public List<YarnBooking> getAll() {
        return bookingRepository.findAll().stream()
                .sorted((first, second) -> second.getBookingDate().compareTo(first.getBookingDate()))
                .toList();
    }

    @Transactional
    public YarnBooking create(YarnBookingDto request) {
        YarnBooking booking = new YarnBooking();
        mapRequest(request, booking);
        return bookingRepository.save(booking);
    }

    @Transactional
    public YarnBooking update(Long id, YarnBookingDto request) {
        YarnBooking booking = getById(id);
        mapRequest(request, booking);
        return bookingRepository.save(booking);
    }

    @Transactional
    public void delete(Long id) {
        YarnBooking booking = getById(id);
        if (inwardRepository.existsByYarnBookingYarnBookingId(id)) {
            throw new IllegalStateException("This booking is linked to a yarn inward record and cannot be deleted.");
        }
        bookingRepository.delete(booking);
    }

    public YarnBooking getById(Long id) {
        return bookingRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Yarn booking not found: " + id));
    }

    private void mapRequest(YarnBookingDto request, YarnBooking booking) {
        if (request.getBookingNo() == null || request.getBookingNo().isBlank()) {
            throw new IllegalArgumentException("Booking number is required");
        }
        String bookingNo = request.getBookingNo().trim();
        bookingRepository.findByBookingNoIgnoreCase(bookingNo).ifPresent(existing -> {
            if (!existing.getYarnBookingId().equals(booking.getYarnBookingId())) {
                throw new IllegalArgumentException("Yarn booking number already exists: " + bookingNo);
            }
        });
        if (request.getBookingDate() == null) {
            throw new IllegalArgumentException("Booking date is required");
        }
        if (request.getSupplierId() == null) {
            throw new IllegalArgumentException("Yarn supplier is required");
        }
        if (request.getBags() == null || request.getBags().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Bags must be greater than zero");
        }
        if (request.getWeightPerBag() == null || request.getWeightPerBag().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Weight per bag must be greater than zero");
        }
        if (request.getRate() == null || request.getRate().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Rate cannot be negative");
        }
        BigDecimal conePerBag = request.getConePerBag();
        BigDecimal gstPercent = request.getGstPercent() == null ? BigDecimal.ZERO : request.getGstPercent();
        if (conePerBag != null && conePerBag.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Cone per bag cannot be negative");
        }
        if (gstPercent.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("GST cannot be negative");
        }
        if (request.getExpectedDeliveryDate() != null
                && request.getExpectedDeliveryDate().isBefore(request.getBookingDate())) {
            throw new IllegalArgumentException("Expected delivery date cannot be before booking date");
        }

        String status = request.getStatus() == null || request.getStatus().isBlank()
                ? "BOOKED"
                : request.getStatus().trim().toUpperCase(Locale.ROOT);
        if (!STATUSES.contains(status)) {
            throw new IllegalArgumentException("Invalid yarn booking status");
        }

        BigDecimal weightKg = request.getBags().multiply(request.getWeightPerBag()).setScale(3, RoundingMode.HALF_UP);
        BigDecimal totalCones = conePerBag == null
                ? null
                : request.getBags().multiply(conePerBag).setScale(3, RoundingMode.HALF_UP);
        BigDecimal baseAmount = weightKg.multiply(request.getRate());
        BigDecimal estimatedAmount = baseAmount
                .multiply(BigDecimal.ONE.add(gstPercent.movePointLeft(2)))
                .setScale(2, RoundingMode.HALF_UP);

        booking.setBookingNo(bookingNo);
        booking.setBookingDate(request.getBookingDate());
        booking.setSupplier(partiesRepository.findById(request.getSupplierId())
                .orElseThrow(() -> new IllegalArgumentException("Yarn supplier not found")));
        booking.setCount(request.getCountId() == null ? null : countRepository.findById(request.getCountId())
                .orElseThrow(() -> new IllegalArgumentException("Yarn count not found")));
        booking.setTickit(request.getTickitId() == null ? null : tickitsRepository.findById(request.getTickitId())
                .orElseThrow(() -> new IllegalArgumentException("Tickit not found")));
        booking.setBags(request.getBags());
        booking.setConePerBag(conePerBag);
        booking.setTotalCones(totalCones);
        booking.setWeightPerBag(request.getWeightPerBag());
        booking.setWeightKg(weightKg);
        booking.setRate(request.getRate());
        booking.setGstPercent(gstPercent);
        booking.setEstimatedAmount(estimatedAmount);
        booking.setExpectedDeliveryDate(request.getExpectedDeliveryDate());
        booking.setStatus(status);
        booking.setRemarks(request.getRemarks() == null ? null : request.getRemarks().trim());
    }
}
