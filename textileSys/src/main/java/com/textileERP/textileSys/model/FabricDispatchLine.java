package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonBackReference;
import jakarta.persistence.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

import java.math.BigDecimal;

@Entity
@Data
@NoArgsConstructor
@Table(name = "fabric_customer_dispatch_line", uniqueConstraints = @UniqueConstraint(
        name = "uk_fabric_dispatch_source_roll", columnNames = {"source_type", "source_id"}))
public class FabricDispatchLine {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_dispatch_line_id")
    private Long fabricDispatchLineId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "fabric_dispatch_id", nullable = false)
    @JsonBackReference("fabric-dispatch-lines")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private FabricDispatch dispatch;

    @Column(name = "source_type", nullable = false, length = 30)
    private String sourceType;

    @Column(name = "source_id", nullable = false)
    private Long sourceId;

    @Column(name = "taga_no", length = 100)
    private String tagaNo;

    @Column(name = "meter", precision = 14, scale = 3, nullable = false)
    private BigDecimal meter;

    @Column(name = "weight", precision = 14, scale = 3)
    private BigDecimal weight;

    @Column(name = "shade", length = 100)
    private String shade;

    @Column(name = "warehouse_location", length = 200)
    private String warehouseLocation;
}
