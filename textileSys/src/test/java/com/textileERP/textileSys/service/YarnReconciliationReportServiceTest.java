package com.textileERP.textileSys.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.textileERP.textileSys.dto.YarnReconciliationReportDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.model.WeftDispatch;
import com.textileERP.textileSys.model.WeftDispatchLine;
import com.textileERP.textileSys.model.YarnCount;
import com.textileERP.textileSys.model.YarnReconciliationReport;
import com.textileERP.textileSys.model.YarnWeavingReturn;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import com.textileERP.textileSys.repository.WeftDispatchRepository;
import com.textileERP.textileSys.repository.YarnCountRepository;
import com.textileERP.textileSys.repository.YarnReconciliationReportRepository;
import com.textileERP.textileSys.repository.YarnWeavingReturnRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class YarnReconciliationReportServiceTest {

    @Test
    void create_calculatesFoldAdjustedUsedYarnAndPersistsSetBalance() {
        Fixture fixture = new Fixture();
        ObjectNode response = (ObjectNode) fixture.service.create(fixture.request("REC-001", "80"));

        BigDecimal expectedUsed = new BigDecimal("80")
                .multiply(new BigDecimal("80"))
                .multiply(new BigDecimal("30"))
                .divide(new BigDecimal("1693.33").multiply(new BigDecimal("20")), 9,
                        java.math.RoundingMode.HALF_UP)
                .multiply(new BigDecimal("1.05"))
                .setScale(3, java.math.RoundingMode.HALF_UP);
        assertEquals(new BigDecimal("20.000"), response.get("inwardYarnKg").decimalValue());
        assertEquals(expectedUsed, response.get("usedYarnKg").decimalValue());
        assertEquals(new BigDecimal("20.000").subtract(expectedUsed),
                response.get("remainingYarnKg").decimalValue());
        assertEquals("Cotton 20s", response.path("summary").get(0).path("yarnName").asText());
        assertEquals(new BigDecimal("80.000"), response.path("calculatedFabricRows").get(0)
                .path("foldMeter").decimalValue());
    }

    @Test
    void create_carriesPreviousRemainingBalanceForwardForTheSameSet() {
        Fixture fixture = new Fixture();
        ObjectNode first = (ObjectNode) fixture.service.create(fixture.request("REC-001", "80"));
        ObjectNode second = (ObjectNode) fixture.service.create(fixture.request("REC-002", "80"));

        assertEquals(first.get("remainingYarnKg").decimalValue(), second.get("openingYarnKg").decimalValue());
        assertEquals(new BigDecimal("20.000"), second.get("inwardYarnKg").decimalValue());
    }

    @Test
    void create_usesTheSelectedSameSetReportForOpeningBalance() {
        Fixture fixture = new Fixture();
        YarnReconciliationReport selectedSource = savedReport(21L, 10L, "REC-021", "12.500");
        YarnReconciliationReport latestSource = savedReport(22L, 10L, "REC-022", "99.000");
        fixture.savedReports.addAll(List.of(latestSource, selectedSource));
        when(fixture.reportRepository.findById(21L)).thenReturn(Optional.of(selectedSource));
        ObjectNode data = (ObjectNode) fixture.request("REC-023", "80").getReportData();
        data.put("openingSourceReportId", 21L);

        ObjectNode response = (ObjectNode) fixture.service.create(fixture.requestWithData("REC-023", data));

        assertEquals(new BigDecimal("12.500"), response.get("openingYarnKg").decimalValue());
        assertEquals(21L, response.get("openingSourceReportId").longValue());
        assertEquals("REC-021", response.get("openingSourceReportNo").asText());
    }

    @Test
    void create_rejectsOpeningBalanceSourceFromAnotherSet() {
        Fixture fixture = new Fixture();
        YarnReconciliationReport otherSetSource = savedReport(31L, 11L, "REC-031", "12.500");
        when(fixture.reportRepository.findById(31L)).thenReturn(Optional.of(otherSetSource));
        ObjectNode data = (ObjectNode) fixture.request("REC-032", "80").getReportData();
        data.put("openingSourceReportId", 31L);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> fixture.service.create(fixture.requestWithData("REC-032", data)));

        assertEquals("The opening balance report must belong to the selected sizing set", error.getMessage());
    }

    @Test
    void create_subtractsReturnedYarnFromInwardYarn() {
        Fixture fixture = new Fixture();
        when(fixture.returnRepository.findById(3L)).thenReturn(Optional.of(new YarnWeavingReturn(
                3L, 1L, "KALAWANT", "Cotton 20s", null, new BigDecimal("2"), null)));
        YarnReconciliationReportDto request = fixture.request("REC-001", "80");
        ((ObjectNode) request.getReportData()).withArray("selectedWeavingReturnIds").add("3");

        ObjectNode response = (ObjectNode) fixture.service.create(request);

        assertEquals(new BigDecimal("18.000"), response.get("inwardYarnKg").decimalValue());
        assertEquals(new BigDecimal("2.000"), response.path("summary").get(0).path("returnedQty").decimalValue());
    }

    @Test
    void create_doesNotCarryOpeningBalanceAcrossSizingSets() {
        Fixture fixture = new Fixture();
        YarnReconciliationReport otherSetReport = new YarnReconciliationReport();
        otherSetReport.setYarnReconciliationReportId(99L);
        otherSetReport.setSizingSetId(11L);
        otherSetReport.setRemainingYarnKg(new BigDecimal("99"));
        otherSetReport.setCreatedAt(LocalDateTime.now().plusDays(1));
        fixture.savedReports.add(otherSetReport);

        ObjectNode response = (ObjectNode) fixture.service.create(fixture.request("REC-001", "80"));

        assertEquals(new BigDecimal("0.000"), response.get("openingYarnKg").decimalValue());
    }

    @Test
    void create_rejectsMissingOrZeroFabricCountBeforeSaving() {
        Fixture fixture = new Fixture();
        YarnReconciliationReportDto request = fixture.request("REC-001", "80");
        request.getReportData().withObject("fabricCalculationOverrides")
                .withObject("7").put("actualCount", "0");

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> fixture.service.create(request));

        assertEquals("Fabric count must be greater than zero", error.getMessage());
    }

    private static YarnReconciliationReport savedReport(
            Long id, Long sizingSetId, String reportNo, String remainingYarn) {
        YarnReconciliationReport report = new YarnReconciliationReport();
        report.setYarnReconciliationReportId(id);
        report.setSizingSetId(sizingSetId);
        report.setReportNo(reportNo);
        report.setRemainingYarnKg(new BigDecimal(remainingYarn));
        report.setCreatedAt(LocalDateTime.now().minusMinutes(100 - id));
        return report;
    }

    private static final class Fixture {
        private final ObjectMapper objectMapper = new ObjectMapper();
        private final SizingSet set = new SizingSet();
        private final FabricInwardFromWeaver fabric = new FabricInwardFromWeaver();
        private final YarnReconciliationReportRepository reportRepository = mock(YarnReconciliationReportRepository.class);
        private final YarnWeavingReturnRepository returnRepository = mock(YarnWeavingReturnRepository.class);
        private final List<YarnReconciliationReport> savedReports = new ArrayList<>();
        private final YarnReconciliationReportService service;

        private Fixture() {
            set.setSizingSetId(10L);
            set.setSetNo("SET-010");
            set.setQuality("Plain");
            set.setStatus("ACTIVE");

            BeamInward beam = new BeamInward();
            beam.setBeamId(1L);
            beam.setSizingSet(set);
            beam.setStatus("In Stock");

            fabric.setFabricInwardId(7L);
            fabric.setSizingSet(set);
            fabric.setMeter(new BigDecimal("100"));

            WeftDispatch dispatch = new WeftDispatch();
            dispatch.setWeftDispatchId(2L);
            dispatch.setSizingSet(set);
            dispatch.setWeavingUnit("KALAWANT");
            WeftDispatchLine line = new WeftDispatchLine();
            line.setWeftDispatchLineId(11L);
            line.setDispatch(dispatch);
            line.setCountName("Cotton 20s");
            line.setGrossWeightKg(new BigDecimal("20"));
            dispatch.setLines(List.of(line));

            YarnCount yarnCount = new YarnCount();
            yarnCount.setCountName("Cotton 20s");
            yarnCount.setCountNumber(20);

            SizingSetRepository setRepository = mock(SizingSetRepository.class);
            FabricInwardFromWeaverRepository fabricRepository = mock(FabricInwardFromWeaverRepository.class);
            WeftDispatchRepository dispatchRepository = mock(WeftDispatchRepository.class);
            BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
            YarnCountRepository yarnCountRepository = mock(YarnCountRepository.class);
            when(setRepository.findById(10L)).thenReturn(Optional.of(set));
            when(fabricRepository.findById(7L)).thenReturn(Optional.of(fabric));
            when(dispatchRepository.findAll()).thenReturn(List.of(dispatch));
            when(beamRepository.findById(1L)).thenReturn(Optional.of(beam));
            when(yarnCountRepository.findAll()).thenReturn(List.of(yarnCount));
            when(reportRepository.findBySizingSetIdOrderByCreatedAtDesc(any()))
                    .thenAnswer(invocation -> savedReports.stream()
                            .filter(report -> report.getSizingSetId().equals(invocation.getArgument(0)))
                            .sorted((first, second) -> second.getCreatedAt().compareTo(first.getCreatedAt()))
                            .toList());
            when(reportRepository.save(any(YarnReconciliationReport.class))).thenAnswer(invocation -> {
                YarnReconciliationReport report = invocation.getArgument(0);
                if (report.getYarnReconciliationReportId() == null) {
                    report.setYarnReconciliationReportId((long) savedReports.size() + 1);
                    savedReports.add(report);
                }
                return report;
            });
            service = new YarnReconciliationReportService(
                    reportRepository,
                    setRepository,
                    fabricRepository,
                    dispatchRepository,
                    returnRepository,
                    beamRepository,
                    yarnCountRepository);
        }

        private YarnReconciliationReportDto request(String reportNo, String foldPercent) {
            ObjectNode data = objectMapper.createObjectNode();
            data.put("reportNo", reportNo);
            data.putArray("selectedBeamIds").add("1");
            data.putArray("selectedFabricIds").add("7");
            data.putArray("selectedWeavingReturnIds");
            data.putArray("selectedYarnSources").addObject()
                    .put("dispatchId", 2L)
                    .put("lineId", 11L);
            data.putObject("foldPercentOverrides").put("7", foldPercent);
            data.putObject("fabricCalculationOverrides").putObject("7")
                    .put("foldPercent", foldPercent)
                    .put("pick", "30")
                    .put("actualCount", "20")
                    .put("reedSpace", "80");

            return requestWithData(reportNo, data);
        }

        private YarnReconciliationReportDto requestWithData(String reportNo, ObjectNode data) {
            YarnReconciliationReportDto request = new YarnReconciliationReportDto();
            request.setSizingSetId(10L);
            request.setReportNo(reportNo);
            request.setWeaverName("KALAWANT");
            request.setReportData(data);
            return request;
        }

    }
}
