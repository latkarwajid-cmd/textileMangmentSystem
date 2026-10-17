package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class FabricProcessingReceiptDto {
    private String processName;
    private LocalDate receiptDate;
    private String challanNo;
    private BigDecimal receivedMeter;
    private List<Line> lines;

    @Data
    public static class Line {
        private Long issueLineId;
        private BigDecimal receivedMeter;
    }
}
