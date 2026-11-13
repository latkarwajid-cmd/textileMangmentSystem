package com.textileERP.textileSys.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_orders")
public class FabricOrder {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "order_id")
    private Long orderId;

    @Column(name = "order_no", length = 50, nullable = false)
    private String orderNo;

    @Column(name = "order_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate orderDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "party_id")
    private Parties party;

    @Column(name = "open_order", nullable = false)
    private Boolean openOrder = false;

    @Column(name = "original_open_order_no", length = 50)
    private String originalOpenOrderNo;

    @Column(name = "source_open_order_id")
    private Long sourceOpenOrderId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "count_id")
    private YarnCount count;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "tickit_id")
    private Tickits tickit;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supplier_id")
    private Parties supplier;

    @Column(name = "quality", length = 255)
    private String quality;

    @Column(name = "lasa", length = 255)
    private String lasa;

    @Column(name = "rate", precision = 12, scale = 2)
    private BigDecimal rate;

    @Column(name = "ordered_meters", precision = 12, scale = 3)
    private BigDecimal orderedMeters;

    @Column(name = "dispatched_meters", precision = 12, scale = 3)
    private BigDecimal dispatchedMeters = BigDecimal.ZERO;

    @Column(name = "status", length = 30)
    private String status = "OPEN";

    @Column(name = "complete")
    private Boolean complete = false;

    @Column(name = "archived")
    private Boolean archived = false;
}
