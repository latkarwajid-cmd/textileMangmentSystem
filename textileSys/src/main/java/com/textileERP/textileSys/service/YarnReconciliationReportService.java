package com.textileERP.textileSys.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class YarnReconciliationReportService {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final BigDecimal DENOMINATOR = new BigDecimal("1693.33");
    private static final BigDecimal WEFT_FACTOR = new BigDecimal("1.05");
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final YarnReconciliationReportRepository repository;
    private final SizingSetRepository sizingSetRepository;
    private final FabricInwardFromWeaverRepository fabricRepository;
    private final WeftDispatchRepository dispatchRepository;
    private final YarnWeavingReturnRepository returnRepository;
    private final BeamInwardRepository beamRepository;
    private final YarnCountRepository yarnCountRepository;

    public YarnReconciliationReportService(
            YarnReconciliationReportRepository repository,
            SizingSetRepository sizingSetRepository,
            FabricInwardFromWeaverRepository fabricRepository,
            WeftDispatchRepository dispatchRepository,
            YarnWeavingReturnRepository returnRepository,
            BeamInwardRepository beamRepository,
            YarnCountRepository yarnCountRepository) {
        this.repository = repository;
        this.sizingSetRepository = sizingSetRepository;
        this.fabricRepository = fabricRepository;
        this.dispatchRepository = dispatchRepository;
        this.returnRepository = returnRepository;
        this.beamRepository = beamRepository;
        this.yarnCountRepository = yarnCountRepository;
    }

    public List<JsonNode> getAll() {
        return repository.findAllByOrderByCreatedAtDesc().stream().map(this::toJson).toList();
    }

    @Transactional
    public JsonNode create(YarnReconciliationReportDto request) {
        return save(request, null);
    }

    @Transactional
    public JsonNode update(Long id, YarnReconciliationReportDto request) {
        return save(request, repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Reconciliation report not found")));
    }

    private JsonNode save(YarnReconciliationReportDto request, YarnReconciliationReport existing) {
        if (request == null || request.getSizingSetId() == null) {
            throw new IllegalArgumentException("Select one sizing set for this reconciliation");
        }
        String reportNo = requiredText(request.getReportNo(), "Reconciliation number is required");
        String weaverName = requiredText(request.getWeaverName(), "Select a weaver");
        if (request.getReportData() == null || !request.getReportData().isObject()) {
            throw new IllegalArgumentException("Reconciliation report data is required");
        }

        SizingSet sizingSet = sizingSetRepository.findById(request.getSizingSetId())
                .orElseThrow(() -> new IllegalArgumentException("Sizing set not found"));
        if ("DELETED".equalsIgnoreCase(sizingSet.getStatus())) {
            throw new IllegalArgumentException("The selected sizing set is deleted");
        }
        if (existing != null && !existing.getSizingSetId().equals(sizingSet.getSizingSetId())) {
            throw new IllegalArgumentException("A saved reconciliation cannot be moved to another sizing set");
        }
        if (existing != null) {
            YarnReconciliationReport latest = repository.findBySizingSetIdOrderByCreatedAtDesc(sizingSet.getSizingSetId())
                    .stream().filter(report -> !report.getYarnReconciliationReportId()
                            .equals(existing.getYarnReconciliationReportId())).findFirst().orElse(null);
            if (latest != null && latest.getCreatedAt().isAfter(existing.getCreatedAt())) {
                throw new IllegalArgumentException("Only the latest completed reconciliation for this set can be updated");
            }
        }

        ObjectNode reportData = (ObjectNode) request.getReportData().deepCopy();
        Set<Long> selectedBeamIds = readIds(reportData.path("selectedBeamIds"), "Select beams for this report");
        if (selectedBeamIds.isEmpty()) throw new IllegalArgumentException("Select at least one beam");
        for (Long beamId : selectedBeamIds) {
            BeamInward beam = beamRepository.findById(beamId)
                    .orElseThrow(() -> new IllegalArgumentException("A selected beam no longer exists"));
            if (beam.getSizingSet() == null
                    || !sizingSet.getSizingSetId().equals(beam.getSizingSet().getSizingSetId())) {
                throw new IllegalArgumentException("All selected beams must belong to the same sizing set");
            }
        }

        Map<String, YarnSummary> summary = new LinkedHashMap<>();
        BigDecimal inwardYarn = calculateInwardYarn(reportData, sizingSet, selectedBeamIds, weaverName, summary);
        BigDecimal usedYarn = calculateUsedYarn(reportData, sizingSet, summary);
        OpeningBalance openingBalance = previousRemaining(
                reportData, sizingSet.getSizingSetId(), existing);
        BigDecimal openingYarn = openingBalance.amount();
        BigDecimal remainingYarn = openingYarn.add(inwardYarn).subtract(usedYarn)
                .setScale(3, RoundingMode.HALF_UP);

        ArrayNode summaryJson = OBJECT_MAPPER.createArrayNode();
        summary.values().forEach(row -> {
            ObjectNode summaryRow = summaryJson.addObject();
            summaryRow.put("yarnName", row.yarnName);
            summaryRow.put("inwardQty", row.inwardKg.setScale(3, RoundingMode.HALF_UP));
            summaryRow.put("returnedQty", row.returnedKg.setScale(3, RoundingMode.HALF_UP));
            summaryRow.put("usedQty", row.usedKg.setScale(3, RoundingMode.HALF_UP));
        });
        reportData.set("summary", summaryJson);
        reportData.put("sizingSetId", sizingSet.getSizingSetId());
        reportData.put("sizingSetNo", sizingSet.getSetNo());
        reportData.put("openingYarnKg", openingYarn);
        if (openingBalance.sourceId() == null) {
            reportData.putNull("openingSourceReportId");
            reportData.putNull("openingSourceReportNo");
        } else {
            reportData.put("openingSourceReportId", openingBalance.sourceId());
            reportData.put("openingSourceReportNo", openingBalance.sourceReportNo());
        }
        reportData.put("inwardYarnKg", inwardYarn);
        reportData.put("usedYarnKg", usedYarn);
        reportData.put("remainingYarnKg", remainingYarn);
        if (existing != null) reportData.put("id", existing.getYarnReconciliationReportId());

        YarnReconciliationReport report = existing == null ? new YarnReconciliationReport() : existing;
        report.setReportNo(reportNo);
        report.setSizingSetId(sizingSet.getSizingSetId());
        report.setSetNo(sizingSet.getSetNo());
        report.setWeaverName(weaverName);
        report.setOpeningYarnKg(openingYarn);
        report.setInwardYarnKg(inwardYarn);
        report.setUsedYarnKg(usedYarn);
        report.setRemainingYarnKg(remainingYarn);
        report.setCreatedAt(existing == null ? LocalDateTime.now() : existing.getCreatedAt());
        report.setReportDataJson(writeJson(reportData));
        YarnReconciliationReport saved = repository.save(report);
        reportData.put("id", saved.getYarnReconciliationReportId());
        report.setReportDataJson(writeJson(reportData));
        repository.save(report);
        return reportData;
    }

    private OpeningBalance previousRemaining(
            ObjectNode reportData,
            Long sizingSetId,
            YarnReconciliationReport existing) {
        JsonNode sourceNode = reportData.path("openingSourceReportId");
        if (reportData.has("openingSourceReportId")) {
            if (sourceNode.isNull() || sourceNode.isTextual() && sourceNode.asText().isBlank()) {
                return new OpeningBalance(BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP), null, null);
            }
            long sourceId = requiredLong(sourceNode, "Select a valid previous reconciliation report");
            YarnReconciliationReport source = repository.findById(sourceId)
                    .orElseThrow(() -> new IllegalArgumentException("The selected opening balance report no longer exists"));
            if (existing != null && sourceId == existing.getYarnReconciliationReportId()) {
                throw new IllegalArgumentException("A reconciliation report cannot use itself as its opening balance");
            }
            if (!sizingSetId.equals(source.getSizingSetId())) {
                throw new IllegalArgumentException("The opening balance report must belong to the selected sizing set");
            }
            return new OpeningBalance(
                    source.getRemainingYarnKg().setScale(3, RoundingMode.HALF_UP),
                    sourceId,
                    source.getReportNo());
        }

        YarnReconciliationReport latest = repository.findBySizingSetIdOrderByCreatedAtDesc(sizingSetId).stream()
                .filter(report -> existing == null
                        || !report.getYarnReconciliationReportId().equals(existing.getYarnReconciliationReportId()))
                .findFirst()
                .orElse(null);
        return latest == null
                ? new OpeningBalance(BigDecimal.ZERO.setScale(3, RoundingMode.HALF_UP), null, null)
                : new OpeningBalance(latest.getRemainingYarnKg().setScale(3, RoundingMode.HALF_UP),
                        latest.getYarnReconciliationReportId(), latest.getReportNo());
    }

    private record OpeningBalance(BigDecimal amount, Long sourceId, String sourceReportNo) {}

    private BigDecimal calculateInwardYarn(
            ObjectNode data,
            SizingSet sizingSet,
            Set<Long> selectedBeamIds,
            String weaverName,
            Map<String, YarnSummary> summary) {
        JsonNode sources = data.path("selectedYarnSources");
        if (!sources.isArray() || sources.isEmpty()) {
            throw new IllegalArgumentException("Select at least one yarn issue row");
        }
        Set<Long> seenLines = new HashSet<>();
        Map<Long, WeftDispatchLine> dispatchLines = new HashMap<>();
        for (WeftDispatch dispatch : dispatchRepository.findAll()) {
            if (dispatch.getLines() != null) {
                dispatch.getLines().forEach(line -> {
                    if (line.getWeftDispatchLineId() != null) {
                        dispatchLines.put(line.getWeftDispatchLineId(), line);
                    }
                });
            }
        }
        BigDecimal inward = BigDecimal.ZERO;
        for (JsonNode source : sources) {
            long lineId = requiredLong(source.path("lineId"), "Selected yarn issue row is missing its source");
            if (!seenLines.add(lineId)) throw new IllegalArgumentException("Duplicate yarn issue rows are not allowed");
            WeftDispatchLine line = dispatchLines.get(lineId);
            if (line == null || line.getDispatch() == null
                    || line.getDispatch().getSizingSet() == null
                    || !sizingSet.getSizingSetId().equals(line.getDispatch().getSizingSet().getSizingSetId())) {
                throw new IllegalArgumentException("A selected yarn issue row does not belong to this set");
            }
            String dispatchWeaver = line.getDispatch().getWeavingUnit() == null
                    ? line.getDispatch().getWeaverPartyName()
                    : line.getDispatch().getWeavingUnit();
            if (dispatchWeaver == null || !dispatchWeaver.trim().equalsIgnoreCase(weaverName.trim())) {
                throw new IllegalArgumentException("A selected yarn issue row does not belong to this weaver");
            }
            BigDecimal weight = nonNegative(line.getGrossWeightKg(), "Issued yarn weight");
            inward = inward.add(weight);
            summaryRow(summary, line.getCountName()).inwardKg =
                    summaryRow(summary, line.getCountName()).inwardKg.add(weight);
        }

        JsonNode returnIdsNode = data.path("selectedWeavingReturnIds");
        if (returnIdsNode.isArray()) {
            Set<Long> seenReturns = new HashSet<>();
            for (JsonNode idNode : returnIdsNode) {
                long returnId = requiredLong(idNode, "Invalid selected yarn return");
                if (!seenReturns.add(returnId)) throw new IllegalArgumentException("Duplicate yarn returns are not allowed");
                YarnWeavingReturn yarnReturn = returnRepository.findById(returnId)
                        .orElseThrow(() -> new IllegalArgumentException("A selected yarn return no longer exists"));
                if (!selectedBeamIds.contains(yarnReturn.getBeamInwardId())) {
                    throw new IllegalArgumentException("A selected yarn return must belong to a selected beam");
                }
                BigDecimal weight = nonNegative(yarnReturn.getWeightKg(), "Returned yarn weight");
                inward = inward.subtract(weight);
                YarnSummary row = summaryRow(summary, yarnReturn.getYarnCount());
                row.returnedKg = row.returnedKg.add(weight);
            }
        }
        return inward.setScale(3, RoundingMode.HALF_UP);
    }

    private BigDecimal calculateUsedYarn(
            ObjectNode data,
            SizingSet sizingSet,
            Map<String, YarnSummary> summary) {
        Set<Long> fabricIds = readIds(data.path("selectedFabricIds"), "Select fabric inward rows");
        if (fabricIds.isEmpty()) throw new IllegalArgumentException("Select at least one fabric inward row");
        JsonNode foldOverrides = data.path("foldPercentOverrides");
        JsonNode calculationOverrides = data.path("fabricCalculationOverrides");
        List<YarnCount> yarnCounts = yarnCountRepository.findAll();
        BigDecimal usedTotal = BigDecimal.ZERO;
        ArrayNode calculatedRows = OBJECT_MAPPER.createArrayNode();
        for (Long fabricId : fabricIds) {
            FabricInwardFromWeaver record = fabricRepository.findById(fabricId)
                    .orElseThrow(() -> new IllegalArgumentException("A selected fabric inward row no longer exists"));
            if (record.getSizingSet() == null
                    || !sizingSet.getSizingSetId().equals(record.getSizingSet().getSizingSetId())) {
                throw new IllegalArgumentException("All selected fabric rows must belong to this sizing set");
            }
            JsonNode rowOverrides = calculationOverrides.path(String.valueOf(fabricId));
            BigDecimal meter = requiredPositive(record.getMeter(), "Fabric meter");
            BigDecimal pick = requiredPositive(calculationValue(rowOverrides, "pick", record.getPick(), "Fabric pick"),
                    "Fabric pick");
            BigDecimal actualCount = requiredPositive(
                    calculationValue(rowOverrides, "actualCount", record.getActualCount(), "Fabric count"),
                    "Fabric count");
            BigDecimal reedSpace = requiredPositive(
                    calculationValue(rowOverrides, "reedSpace", record.getReedSpace(), "Fabric reed space"),
                    "Fabric reed space");
            JsonNode foldValue = rowOverrides.path("foldPercent");
            if (foldValue.isMissingNode() || foldValue.isNull()) {
                foldValue = foldOverrides.path(String.valueOf(fabricId));
            }
            BigDecimal foldPercent = foldValue.isTextual() && foldValue.asText().isBlank()
                    ? BigDecimal.ZERO
                    : foldValue.isMissingNode() || foldValue.isNull()
                            ? (record.getFold() == null ? BigDecimal.ZERO : record.getFold())
                            : decimal(foldValue, "Fold percentage");
            if (foldPercent.signum() < 0) throw new IllegalArgumentException("Fold percentage must be zero or greater");

            BigDecimal foldMeter = meter.multiply(foldPercent)
                    .divide(HUNDRED, 9, RoundingMode.HALF_UP);
            BigDecimal weftConsumption = reedSpace.multiply(pick)
                    .divide(DENOMINATOR.multiply(actualCount), 9, RoundingMode.HALF_UP)
                    .multiply(WEFT_FACTOR);
            BigDecimal used = foldMeter.multiply(weftConsumption);
            usedTotal = usedTotal.add(used);

            YarnCount matchedCount = yarnCounts.stream()
                    .filter(count -> BigDecimal.valueOf(count.getCountNumber()).compareTo(actualCount) == 0)
                    .findFirst().orElse(null);
            String yarnName = matchedCount == null ? "Count " + actualCount.stripTrailingZeros().toPlainString()
                    : matchedCount.getCountName();
            summaryRow(summary, yarnName).usedKg = summaryRow(summary, yarnName).usedKg.add(used);
            ObjectNode calculated = calculatedRows.addObject();
            calculated.put("fabricInwardId", fabricId);
            calculated.put("yarnName", yarnName);
            calculated.put("foldPercent", foldPercent);
            calculated.put("foldMeter", foldMeter.setScale(3, RoundingMode.HALF_UP));
            calculated.put("pick", pick);
            calculated.put("actualCount", actualCount);
            calculated.put("reedSpace", reedSpace);
            calculated.put("weftConsumption", weftConsumption);
            calculated.put("usedYarnKg", used.setScale(3, RoundingMode.HALF_UP));
        }
        data.set("calculatedFabricRows", calculatedRows);
        return usedTotal.setScale(3, RoundingMode.HALF_UP);
    }

    private BigDecimal calculationValue(JsonNode overrides, String field, BigDecimal fallback, String label) {
        JsonNode value = overrides.path(field);
        if (value.isMissingNode() || value.isNull() || value.isTextual() && value.asText().isBlank()) {
            return fallback;
        }
        return decimal(value, label);
    }

    private YarnSummary summaryRow(Map<String, YarnSummary> summary, String name) {
        String yarnName = name == null || name.isBlank() ? "Unknown" : name.trim();
        String key = yarnName.toLowerCase(Locale.ROOT);
        return summary.computeIfAbsent(key, ignored -> new YarnSummary(yarnName));
    }

    private Set<Long> readIds(JsonNode node, String message) {
        if (!node.isArray()) throw new IllegalArgumentException(message);
        Set<Long> ids = new HashSet<>();
        for (JsonNode value : node) ids.add(requiredLong(value, message));
        return ids;
    }

    private long requiredLong(JsonNode node, String message) {
        try {
            long value = node.isNumber() ? node.longValue() : Long.parseLong(node.asText());
            if (value <= 0) throw new NumberFormatException();
            return value;
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(message);
        }
    }

    private BigDecimal decimal(JsonNode node, String label) {
        try {
            BigDecimal value = node.isNumber() ? node.decimalValue() : new BigDecimal(node.asText());
            if (value.signum() < 0) throw new NumberFormatException();
            return value;
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(label + " must be zero or greater");
        }
    }

    private BigDecimal requiredPositive(BigDecimal value, String label) {
        if (value == null || value.signum() <= 0) {
            throw new IllegalArgumentException(label + " must be greater than zero");
        }
        return value;
    }

    private BigDecimal nonNegative(BigDecimal value, String label) {
        if (value == null || value.signum() < 0) {
            throw new IllegalArgumentException(label + " must be zero or greater");
        }
        return value;
    }

    private String requiredText(String value, String message) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException(message);
        return value.trim();
    }

    private String writeJson(JsonNode data) {
        try {
            return OBJECT_MAPPER.writeValueAsString(data);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not save reconciliation report data", exception);
        }
    }

    private JsonNode toJson(YarnReconciliationReport report) {
        try {
            ObjectNode data = (ObjectNode) OBJECT_MAPPER.readTree(report.getReportDataJson());
            data.put("id", report.getYarnReconciliationReportId());
            data.put("reportNo", report.getReportNo());
            data.put("sizingSetId", report.getSizingSetId());
            data.put("sizingSetNo", report.getSetNo());
            data.put("weaverName", report.getWeaverName());
            data.put("openingYarnKg", report.getOpeningYarnKg());
            data.put("inwardYarnKg", report.getInwardYarnKg());
            data.put("usedYarnKg", report.getUsedYarnKg());
            data.put("remainingYarnKg", report.getRemainingYarnKg());
            data.put("createdAt", report.getCreatedAt().toString());
            return data;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not read saved reconciliation report data", exception);
        }
    }

    private static final class YarnSummary {
        private final String yarnName;
        private BigDecimal inwardKg = BigDecimal.ZERO;
        private BigDecimal returnedKg = BigDecimal.ZERO;
        private BigDecimal usedKg = BigDecimal.ZERO;

        private YarnSummary(String yarnName) {
            this.yarnName = yarnName;
        }
    }
}
