package com.textileERP.textileSys.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Data
@NoArgsConstructor
@Table(name = "yarn_reconciliation_report", uniqueConstraints = {
        @UniqueConstraint(name = "uk_yarn_reconciliation_report_no", columnNames = "report_no")
})
public class YarnReconciliationReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "yarn_reconciliation_report_id")
    private Long yarnReconciliationReportId;

    @Column(name = "report_no", nullable = false, length = 100)
    private String reportNo;

    @Column(name = "sizing_set_id", nullable = false)
    private Long sizingSetId;

    @Column(name = "set_no", nullable = false, length = 100)
    private String setNo;

    @Column(name = "weaver_name", nullable = false, length = 200)
    private String weaverName;

    @Column(name = "opening_yarn_kg", nullable = false, precision = 16, scale = 3)
    private BigDecimal openingYarnKg;

    @Column(name = "inward_yarn_kg", nullable = false, precision = 16, scale = 3)
    private BigDecimal inwardYarnKg;

    @Column(name = "used_yarn_kg", nullable = false, precision = 16, scale = 3)
    private BigDecimal usedYarnKg;

    @Column(name = "remaining_yarn_kg", nullable = false, precision = 16, scale = 3)
    private BigDecimal remainingYarnKg;

    @Column(name = "report_data_json", nullable = false, columnDefinition = "LONGTEXT")
    private String reportDataJson;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
