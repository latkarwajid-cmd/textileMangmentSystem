package com.textileERP.textileSys.model;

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
@Table(name = "yarn_inward")
public class YarnInward {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "yarn_inward_id")
    private Long yarnInwardId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "order_id")
    private FabricOrder order;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "yarn_booking_id")
    private YarnBooking yarnBooking;

    @Column(name = "inward_date", nullable = false)
    private LocalDate inwardDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "count_id")
    private YarnCount count;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "tickit_id")
    private Tickits tickit;

    @Column(name = "original_bags", precision = 12, scale = 3)
    private BigDecimal originalBags;

    @Column(name = "original_weight_kg", precision = 12, scale = 3)
    private BigDecimal originalWeightKg;

    @Column(name = "bags", precision = 12, scale = 3)
    private BigDecimal bags;

    @Column(name = "taga", precision = 12, scale = 3)
    private BigDecimal taga;

    @Column(name = "type", length = 20, nullable = false)
    private String type = "FRESH";

    @Column(name = "weight_kg", precision = 12, scale = 3)
    private BigDecimal weightKg;

    @Column(name = "weight_per_bag", precision = 12, scale = 3)
    private BigDecimal weightPerBag;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supplier_id")
    private Parties supplier;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "storage_location_id")
    private YarnStorageLocation storageLocation;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "storage_sizing_id")
    private SizingUnit storageSizingUnit;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "storage_party_id")
    private Parties storageParty;

    @Column(name = "bill_no", length = 50)
    private String billNo;

    @Column(name = "source_set_no", length = 100)
    private String sourceSetNo;

    @Column(name = "source_gatepass_no", length = 100)
    private String sourceGatepassNo;

    @Column(name = "rate", precision = 12, scale = 2)
    private BigDecimal rate;

    @Column(name = "gst_percent", precision = 5, scale = 2)
    private BigDecimal gstPercent;

    @Column(name = "calculated_amount", precision = 14, scale = 2)
    private BigDecimal calculatedAmount;

    @Column(name = "actual_amount", precision = 14, scale = 2)
    private BigDecimal actualAmount;

    @Column(name = "bill_amount", precision = 14, scale = 2)
    private BigDecimal billAmount;
    @Column(name = "original_cone", precision = 12, scale = 3)
    private BigDecimal originalYCone;

    @Column(name = "cone", precision = 12, scale = 3)
    private BigDecimal yCone;

    @Column(name = "cone_per_bag", precision = 12, scale = 3)
    private BigDecimal conePerBag;

//NEW CHANGES IN DB
    @Column(name = "days")
    private Integer days;

    @Column(name = "receivable", precision = 14, scale = 2)
    private BigDecimal receivable;

    @Column(name = "tcs", precision = 14, scale = 2)
    private BigDecimal tcs;

    @Column(name = "add_amount", precision = 14, scale = 2)
    private BigDecimal addAmount;

    @Column(name = "gst", precision = 14, scale = 2)
    private BigDecimal gst;

    @Column(name = "tds", precision = 14, scale = 2)
    private BigDecimal tds;

    @Column(name = "interest", precision = 14, scale = 2)
    private BigDecimal interest;

    @Column(name = "remark", columnDefinition = "TEXT")
    private String remark;

    @Column(name = "remark2", columnDefinition = "TEXT")
    private String remark2;

    @Column(name = "target_shade", length = 100)
    private String targetShade;

    @Column(name = "inventory_status", length = 50)
    private String inventoryStatus;

    @Column(name = "archived")
    private Boolean archived = false;


}
