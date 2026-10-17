package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonBackReference;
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
@Table(
        name = "fabric_processing_receipt_line",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_processing_receipt_source_issue_line",
                columnNames = "source_issue_line_id"
        )
)
public class FabricProcessingReceiptLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_processing_receipt_line_id")
    private Long fabricProcessingReceiptLineId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fabric_processing_receipt_id", nullable = false)
    @JsonBackReference("fabric-processing-receipt-lines")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private FabricProcessingReceipt receipt;

    @Column(name = "source_issue_id", nullable = false)
    private Long sourceIssueId;

    @Column(name = "source_issue_line_id", nullable = false)
    private Long sourceIssueLineId;

    @Column(name = "source_challan_no", length = 100)
    private String sourceChallanNo;

    @Column(name = "order_no", length = 100)
    private String orderNo;

    @Column(name = "set_no", length = 100)
    private String setNo;

    @Column(name = "sr_no")
    private Integer srNo;

    @Column(name = "taga_no", length = 100)
    private String tagaNo;

    @Column(name = "l_no", length = 100)
    private String lNo;

    @Column(name = "sent_meter", precision = 14, scale = 3)
    private BigDecimal sentMeter;

    @Column(name = "received_meter", precision = 14, scale = 3)
    private BigDecimal receivedMeter;
}
