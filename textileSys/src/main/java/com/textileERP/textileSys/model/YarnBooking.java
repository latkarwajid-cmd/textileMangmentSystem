package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "yarn_bookings")
public class YarnBooking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "yarn_booking_id")
    private Long yarnBookingId;

    @Column(name = "booking_no", nullable = false, unique = true, length = 50)
    private String bookingNo;

    @Column(name = "booking_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate bookingDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Parties supplier;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "count_id")
    private YarnCount count;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "tickit_id")
    private Tickits tickit;

    @Column(name = "bags", precision = 12, scale = 3, nullable = false)
    private BigDecimal bags;

    @Column(name = "cone_per_bag", precision = 12, scale = 3)
    private BigDecimal conePerBag;

    @Column(name = "total_cones", precision = 12, scale = 3)
    private BigDecimal totalCones;

    @Column(name = "weight_per_bag", precision = 12, scale = 3, nullable = false)
    private BigDecimal weightPerBag;

    @Column(name = "weight_kg", precision = 12, scale = 3, nullable = false)
    private BigDecimal weightKg;

    @Column(name = "rate", precision = 12, scale = 2, nullable = false)
    private BigDecimal rate;

    @Column(name = "gst_percent", precision = 5, scale = 2)
    private BigDecimal gstPercent;

    @Column(name = "estimated_amount", precision = 14, scale = 2)
    private BigDecimal estimatedAmount;

    @Column(name = "expected_delivery_date")
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate expectedDeliveryDate;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "BOOKED";

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;
}
