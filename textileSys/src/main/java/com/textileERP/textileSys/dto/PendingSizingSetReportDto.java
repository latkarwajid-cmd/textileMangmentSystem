package com.textileERP.textileSys.dto;

import com.textileERP.textileSys.model.SizingSet;
import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class PendingSizingSetReportDto {
    private SizingSet sizingSet;
    private int expectedBeams;
    private int receivedBeams;
    private String beamStatus;
    private String pendingStage;
}
