package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "inward_bill")
public class InwardBill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "inward_bill_id")
    private Long inwardBillId;

    @Column(name = "bill_type", nullable = false, length = 50)
    private String billType;

    @Column(name = "inward_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate inwardDate;

    @Column(name = "invoice_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate invoiceDate;

    @Column(name = "bill_no", nullable = false, length = 100)
    private String billNo;

    @Column(name = "party_name", nullable = false, length = 200)
    private String partyName;

    @Column(name = "party_address", columnDefinition = "TEXT")
    private String partyAddress;

    @Column(name = "party_gstin", length = 30)
    private String partyGstin;

    @Column(name = "party_state_code", length = 2)
    private String partyStateCode;

    @Column(name = "firm_name", nullable = false, length = 200)
    private String firmName;

    @Column(name = "firm_address", columnDefinition = "TEXT")
    private String firmAddress;

    @Column(name = "firm_gstin", length = 30)
    private String firmGstin;

    @Column(name = "firm_state_code", length = 2)
    private String firmStateCode;

    @Column(name = "bank_details", columnDefinition = "TEXT")
    private String bankDetails;

    @Column(name = "broker_name", length = 200)
    private String brokerName;

    @Column(name = "credit_days")
    private Integer creditDays;

    @Column(name = "due_date")
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate dueDate;

    @Column(name = "transport_details_json", columnDefinition = "TEXT")
    private String transportDetailsJson;

    @Column(name = "gst_rate", precision = 5, scale = 2)
    private BigDecimal gstRate;

    @Column(name = "add_amount", precision = 14, scale = 2)
    private BigDecimal addAmount;

    @Column(name = "less_amount", precision = 14, scale = 2)
    private BigDecimal lessAmount;

    @Column(name = "round_off", precision = 14, scale = 2)
    private BigDecimal roundOff;

    @Column(name = "line_items_json", nullable = false, columnDefinition = "LONGTEXT")
    private String lineItemsJson;

    @Column(name = "taxable_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal taxableAmount;

    @Column(name = "cgst_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal cgstAmount;

    @Column(name = "sgst_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal sgstAmount;

    @Column(name = "igst_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal igstAmount;

    @Column(name = "total_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
