package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonBackReference;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

import java.math.BigDecimal;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_inward_taga_row")
public class FabricInwardTagaRow {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_inward_taga_row_id")
    private Long fabricInwardTagaRowId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fabric_inward_id", nullable = false)
    @JsonBackReference("fabric-inward-taga-rows")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private FabricInwardFromWeaver fabricInward;

    @Column(name = "sr_no")
    private Integer srNo;

    @Column(name = "taga_no", length = 100)
    private String tagaNo;

    @Column(name = "meter", precision = 14, scale = 3)
    private BigDecimal meter;

    @Column(name = "weight", precision = 14, scale = 3)
    private BigDecimal weight;

    @Column(name = "gram", precision = 14, scale = 3)
    private BigDecimal gram;

    @Column(name = "l_no", length = 100)
    @JsonProperty("lNo")
    private String lNo;

    @Column(name = "issued_for_processing", nullable = false)
    private Boolean issuedForProcessing = false;
}
