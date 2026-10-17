package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class FabricProcessingIssueDto {
    private Long sizingSetId;
    private String processName;
    private String processingChallanNo;
    private LocalDate issueDate;
    private List<Long> retainedIssueLineIds;
    private List<Line> lines;

    @Data
    public static class Line {
        private Long sourceInwardId;
        private List<Long> tagaRowIds;
        private BigDecimal taga;
        private BigDecimal meter;
        private BigDecimal weight;
    }
}
