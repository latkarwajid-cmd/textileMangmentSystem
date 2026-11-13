package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class OpenFabricOrderConversionDto {
    private LocalDate orderDate;
    private List<Allocation> allocations;

    @Data
    public static class Allocation {
        private String orderNo;
        private Long partyId;
        private BigDecimal orderedMeters;
    }
}
