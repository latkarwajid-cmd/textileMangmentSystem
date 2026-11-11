package com.textileERP.textileSys.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class SizingYarnInwardDto {

    private Long sizingSetId;

    private String orderNo;

    private Long orderId;

    private Long sizingId;

    private LocalDate inwardDate;

    private Long countId;

    private Long tickitId;

    private BigDecimal bags;

    private BigDecimal weightKg;

    private String itemType;

    private BigDecimal conesReturned;

    private BigDecimal conesPerBag;

    private String destinationWarehouse;

    private String countAndTicket;

    private BigDecimal issuedBags;

    private BigDecimal issuedCones;

    private BigDecimal issuedGrossWeight;

    private BigDecimal emptyConeTareGrams;

    private BigDecimal netYarnConsumedKg;

    private String sizingCount;

    private String multipleTypeDetails;

    private Long partyId;

    private String remark;
}
