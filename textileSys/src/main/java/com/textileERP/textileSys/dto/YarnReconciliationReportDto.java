package com.textileERP.textileSys.dto;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.Data;

@Data
public class YarnReconciliationReportDto {
    private Long sizingSetId;
    private String reportNo;
    private String weaverName;
    private JsonNode reportData;
}
