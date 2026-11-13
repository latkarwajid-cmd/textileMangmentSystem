package com.textileERP.textileSys.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
public class FabricInwardFromWeaverDto {
    private Long sizingSetId;
    private Long weftDispatchId;
    private Long beamInwardId;
    private String weaverName;
    private LocalDate inwardDate;
    private String challanNo;
    private String taga;
    private BigDecimal meter;
    private BigDecimal weight;
    private BigDecimal weightGramPerMeter;
    private BigDecimal fold;
    private BigDecimal pick;
    private BigDecimal actualCount;
    private BigDecimal reedSpace;
    private List<TagaRow> tagaRows;

    @Data
    public static class TagaRow {
        private Integer srNo;
        private String tagaNo;
        private BigDecimal meter;
        private BigDecimal weight;
        private BigDecimal gram;
        @JsonProperty("lNo")
        private String lNo;
    }
}
