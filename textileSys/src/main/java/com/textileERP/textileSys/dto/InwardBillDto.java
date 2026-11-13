package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class InwardBillDto {
    private String billType;
    private LocalDate inwardDate;
    private LocalDate invoiceDate;
    private String billNo;
    private String partyName;
    private String partyAddress;
    private String partyGstin;
    private String partyStateCode;
    private String firmName;
    private String firmAddress;
    private String firmGstin;
    private String firmStateCode;
    private String bankDetails;
    private String brokerName;
    private Integer creditDays;
    private LocalDate dueDate;
    private String transportDetailsJson;
    private BigDecimal gstRate;
    private BigDecimal addAmount;
    private BigDecimal lessAmount;
    private BigDecimal roundOff;
    private String lineItemsJson;
    private BigDecimal taxableAmount;
    private BigDecimal cgstAmount;
    private BigDecimal sgstAmount;
    private BigDecimal igstAmount;
    private BigDecimal totalAmount;
}
