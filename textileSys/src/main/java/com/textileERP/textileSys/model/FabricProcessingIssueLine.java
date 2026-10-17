package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonBackReference;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_processing_issue_line")
public class FabricProcessingIssueLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_processing_issue_line_id")
    private Long fabricProcessingIssueLineId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fabric_processing_issue_id", nullable = false)
    @JsonBackReference("fabric-processing-lines")
    private FabricProcessingIssue issue;

    @Column(name = "source_inward_id", nullable = false)
    private Long sourceInwardId;

    @Column(name = "source_taga_row_id")
    private Long sourceTagaRowId;

    @Column(name = "source_challan_no", length = 100)
    private String sourceChallanNo;

    @Column(name = "sr_no")
    private Integer srNo;

    @Column(name = "taga_no", length = 100)
    private String tagaNo;

    @Column(name = "l_no", length = 100)
    private String lNo;

    @Column(name = "taga", precision = 14, scale = 3)
    private BigDecimal taga;

    @Column(name = "meter", precision = 14, scale = 3)
    private BigDecimal meter;

    @Column(name = "weight", precision = 14, scale = 3)
    private BigDecimal weight;

    @Column(name = "weight_gram_per_meter", precision = 14, scale = 3)
    private BigDecimal weightGramPerMeter;

    @Column(name = "gram", precision = 14, scale = 3)
    private BigDecimal gram;
}
