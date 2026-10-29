package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.PendingSizingSetReportDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.service.BeamInwardService;
import com.textileERP.textileSys.service.SizingSetService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/reports/pending-sizing-sets")
@CrossOrigin(origins = "*")
public class PendingSizingSetReportController {

    private final SizingSetService sizingSetService;
    private final BeamInwardService beamInwardService;

    public PendingSizingSetReportController(SizingSetService sizingSetService, BeamInwardService beamInwardService) {
        this.sizingSetService = sizingSetService;
        this.beamInwardService = beamInwardService;
    }

    @GetMapping
    public ResponseEntity<List<PendingSizingSetReportDto>> getReport(
            @RequestParam(required = false) Long firmId,
            @RequestParam(required = false) Long sizingId,
            @RequestParam(required = false) String beamStatus) {
        Map<Long, List<BeamInward>> beamsBySet = beamInwardService.getAll().stream()
                .filter(beam -> beam.getSizingSet() != null)
                .collect(Collectors.groupingBy(beam -> beam.getSizingSet().getSizingSetId()));

        List<PendingSizingSetReportDto> report = sizingSetService.getAllSizingSets().stream()
                .filter(set -> set.getStatus() == null || !"DELETED".equalsIgnoreCase(set.getStatus()))
                .filter(set -> firmId == null || (set.getOrder() != null
                        && set.getOrder().getSupplier() != null
                        && firmId.equals(set.getOrder().getSupplier().getPartyId())))
                .filter(set -> sizingId == null || (set.getSizingUnit() != null
                        && sizingId.equals(set.getSizingUnit().getSizingId())))
                .map(set -> toReportRow(set, beamsBySet.getOrDefault(set.getSizingSetId(), List.of())))
                .filter(row -> beamStatus == null || beamStatus.isBlank()
                        || beamStatus.equalsIgnoreCase(row.getBeamStatus()))
                .sorted((first, second) -> compareSetNumbers(first.getSizingSet().getSetNo(), second.getSizingSet().getSetNo()))
                .toList();
        return ResponseEntity.ok(report);
    }

    private PendingSizingSetReportDto toReportRow(SizingSet set, List<BeamInward> beams) {
        int received = beams.size();
        int expected = beams.stream()
                .map(BeamInward::getTotalBeamsCount)
                .filter(Objects::nonNull)
                .max(Integer::compareTo)
                .orElse(received);
        String status = received == 0 ? "NOT_RECEIVED" : received < expected ? "PARTIAL" : "FULL";
        boolean yarnReceived = set.getYarnLines() != null && !set.getYarnLines().isEmpty()
                || (set.getWeightKg() != null && set.getWeightKg().signum() > 0);
        return new PendingSizingSetReportDto(set, expected, received, status, yarnReceived ? "BEAM_PENDING" : "YARN_NOT_RECEIVED");
    }

    private int compareSetNumbers(String first, String second) {
        String firstValue = first == null ? "" : first.trim().toUpperCase();
        String secondValue = second == null ? "" : second.trim().toUpperCase();
        java.util.regex.Matcher firstMatch = java.util.regex.Pattern.compile("^(.*?)(\\d+)$").matcher(firstValue);
        java.util.regex.Matcher secondMatch = java.util.regex.Pattern.compile("^(.*?)(\\d+)$").matcher(secondValue);
        if (firstMatch.matches() && secondMatch.matches()) {
            int numberCompare = Integer.compare(Integer.parseInt(firstMatch.group(2)), Integer.parseInt(secondMatch.group(2)));
            if (numberCompare != 0) return numberCompare;
        }
        return firstValue.compareTo(secondValue);
    }
}
