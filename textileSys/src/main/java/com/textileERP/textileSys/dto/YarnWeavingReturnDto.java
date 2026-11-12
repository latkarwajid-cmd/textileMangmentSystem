package com.textileERP.textileSys.dto;

import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class YarnWeavingReturnDto {
    private Long beamInwardId;
    private String yarnCount;
    private LocalDate returnDate;
    private BigDecimal weightKg;
    private String remark;
}
