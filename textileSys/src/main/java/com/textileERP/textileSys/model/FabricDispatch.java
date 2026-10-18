package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Data
@NoArgsConstructor
@Table(name = "fabric_customer_dispatch")
public class FabricDispatch {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_dispatch_id")
    private Long fabricDispatchId;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private FabricOrder order;

    @Column(name = "dispatch_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate dispatchDate;

    @Column(name = "challan_no", length = 100)
    private String challanNo;

    @Column(name = "invoice_no", length = 100)
    private String invoiceNo;

    @Column(name = "vehicle_no", length = 100)
    private String vehicleNo;

    @Column(name = "transport_party_name", length = 200)
    private String transportPartyName;

    @Column(name = "total_meters", precision = 14, scale = 3, nullable = false)
    private BigDecimal totalMeters = BigDecimal.ZERO;

    @Column(name = "total_weight", precision = 14, scale = 3, nullable = false)
    private BigDecimal totalWeight = BigDecimal.ZERO;

    @OneToMany(mappedBy = "dispatch", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference("fabric-dispatch-lines")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<FabricDispatchLine> lines = new ArrayList<>();
}
