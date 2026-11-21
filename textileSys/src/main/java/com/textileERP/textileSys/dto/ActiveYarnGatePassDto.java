package com.textileERP.textileSys.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ActiveYarnGatePassDto {
    private Long yarnInwardId;
    private LocalDate inwardDate;
    private String billNo;
    private String orderNo;
    private String supplierName;
    private Long countId;
    private String countName;
    private Long tickitId;
    private String tickitName;
    private BigDecimal bags;
    private BigDecimal weightKg;
}
