package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.YarnBookingDto;
import com.textileERP.textileSys.model.Parties;
import com.textileERP.textileSys.model.YarnBooking;
import com.textileERP.textileSys.repository.PartiesRepository;
import com.textileERP.textileSys.repository.TickitsRepository;
import com.textileERP.textileSys.repository.YarnBookingRepository;
import com.textileERP.textileSys.repository.YarnCountRepository;
import com.textileERP.textileSys.repository.YarnInwardRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class YarnBookingServiceTest {

    private final YarnBookingRepository bookingRepository = mock(YarnBookingRepository.class);
    private final PartiesRepository partiesRepository = mock(PartiesRepository.class);
    private final YarnCountRepository countRepository = mock(YarnCountRepository.class);
    private final TickitsRepository tickitsRepository = mock(TickitsRepository.class);
    private final YarnInwardRepository inwardRepository = mock(YarnInwardRepository.class);
    private final YarnBookingService service = new YarnBookingService(
            bookingRepository, partiesRepository, countRepository, tickitsRepository, inwardRepository);

    @BeforeEach
    void setUp() {
        when(partiesRepository.findById(1L)).thenReturn(Optional.of(new Parties()));
        when(bookingRepository.save(any(YarnBooking.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void createCalculatesConesWeightAndGstInclusiveAmount() {
        YarnBooking saved = service.create(request());

        assertEquals(new BigDecimal("20.000"), saved.getTotalCones());
        assertEquals(new BigDecimal("100.000"), saved.getWeightKg());
        assertEquals(new BigDecimal("1050.00"), saved.getEstimatedAmount());
        assertEquals("BOOKED", saved.getStatus());
    }

    @Test
    void createRejectsZeroBags() {
        YarnBookingDto request = request();
        request.setBags(BigDecimal.ZERO);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class, () -> service.create(request));

        assertEquals("Bags must be greater than zero", error.getMessage());
    }

    private YarnBookingDto request() {
        YarnBookingDto request = new YarnBookingDto();
        request.setBookingNo("YB-001");
        request.setBookingDate(LocalDate.of(2026, 11, 13));
        request.setSupplierId(1L);
        request.setBags(new BigDecimal("10"));
        request.setConePerBag(new BigDecimal("2"));
        request.setWeightPerBag(new BigDecimal("10"));
        request.setRate(new BigDecimal("10"));
        request.setGstPercent(new BigDecimal("5"));
        return request;
    }
}
