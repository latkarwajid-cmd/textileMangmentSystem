package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class YarnBookingDto {
    private String bookingNo;
    private LocalDate bookingDate;
    private Long supplierId;
    private Long countId;
    private Long tickitId;
    private BigDecimal bags;
    private BigDecimal conePerBag;
    private BigDecimal weightPerBag;
    private BigDecimal rate;
    private BigDecimal gstPercent;
    private LocalDate expectedDeliveryDate;
    private String status;
    private String remarks;
}
