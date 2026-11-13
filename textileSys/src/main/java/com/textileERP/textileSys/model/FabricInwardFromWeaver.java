package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.ToString;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_inward_from_weaver")
public class FabricInwardFromWeaver {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_inward_id")
    private Long fabricInwardId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "sizing_set_id", nullable = false)
    private SizingSet sizingSet;

    @Column(name = "inward_date")
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate inwardDate;

    @Column(name = "set_no", nullable = false, length = 100)
    private String setNo;

    @Column(name = "challan_no", nullable = false, length = 100)
    private String challanNo;

    @Column(name = "order_no", length = 100)
    private String orderNo;

    @Column(name = "weaver_name", length = 200)
    private String weaverName;

    @Column(name = "weaving_unit", length = 200)
    private String weavingUnit;

    @Column(name = "weft_dispatch_id")
    private Long weftDispatchId;

    @Column(name = "beam_inward_id")
    private Long beamInwardId;

    @Column(name = "quality", length = 255)
    private String quality;

    @Column(name = "taga", length = 100)
    private String taga;

    @Column(name = "meter", precision = 14, scale = 3)
    private BigDecimal meter;

    @Column(name = "weight_kg", precision = 14, scale = 3)
    private BigDecimal weight;

    @Column(name = "weight_gram_per_meter", precision = 14, scale = 3)
    private BigDecimal weightGramPerMeter;

    @Column(name = "fold", precision = 14, scale = 3)
    private BigDecimal fold;

    @Column(name = "pick", precision = 14, scale = 3)
    private BigDecimal pick;

    @Column(name = "actual_count", precision = 14, scale = 3)
    private BigDecimal actualCount;

    @Column(name = "reed_space", precision = 14, scale = 3)
    private BigDecimal reedSpace;

    @Column(name = "archived")
    private Boolean archived = false;

    @OneToMany(mappedBy = "fabricInward", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference("fabric-inward-taga-rows")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<FabricInwardTagaRow> tagaRows = new ArrayList<>();
}
