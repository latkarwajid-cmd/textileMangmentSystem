package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class FabricDispatchDto {
    private Long orderId;
    private LocalDate dispatchDate;
    private String challanNo;
    private String invoiceNo;
    private String vehicleNo;
    private String transportPartyName;
    private List<Line> lines;

    @Data
    public static class Line {
        private String sourceType;
        private Long sourceId;
        private String tagaNo;
        private BigDecimal meter;
        private BigDecimal weight;
        private String shade;
        private String warehouseLocation;
    }
}
