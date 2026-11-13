package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricInwardFromWeaverDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.FabricInwardTagaRow;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;

@Service
public class FabricInwardFromWeaverService {

    private final FabricInwardFromWeaverRepository repository;
    private final SizingSetRepository sizingSetRepository;
    private final BeamInwardRepository beamInwardRepository;

    public FabricInwardFromWeaverService(
            FabricInwardFromWeaverRepository repository,
            SizingSetRepository sizingSetRepository,
            BeamInwardRepository beamInwardRepository) {
        this.repository = repository;
        this.sizingSetRepository = sizingSetRepository;
        this.beamInwardRepository = beamInwardRepository;
    }

    public List<FabricInwardFromWeaver> getAll() {
        return repository.findAll().stream()
                .filter(record -> !Boolean.TRUE.equals(record.getArchived()))
                .toList();
    }

    @Transactional
    public FabricInwardFromWeaver create(FabricInwardFromWeaverDto request) {
        return saveRequest(request, new FabricInwardFromWeaver());
    }

    @Transactional
    public FabricInwardFromWeaver update(Long id, FabricInwardFromWeaverDto request) {
        FabricInwardFromWeaver record = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Fabric inward record not found"));
        if (Boolean.TRUE.equals(record.getArchived())) {
            throw new IllegalArgumentException("Fabric inward record has been deleted");
        }
        return saveRequest(request, record);
    }

    @Transactional
    public void delete(Long id) {
        FabricInwardFromWeaver record = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Fabric inward record not found"));
        if (record.getTagaRows() != null
                && record.getTagaRows().stream().anyMatch(row -> Boolean.TRUE.equals(row.getIssuedForProcessing()))) {
            throw new IllegalArgumentException(
                    "This Fabric Inward record cannot be deleted while Taga is issued for processing");
        }
        record.setArchived(true);
        repository.save(record);
    }

    private FabricInwardFromWeaver saveRequest(FabricInwardFromWeaverDto request, FabricInwardFromWeaver record) {
        if (request == null || request.getSizingSetId() == null) {
            throw new IllegalArgumentException("Select a sizing set");
        }
        if (record.getFabricInwardId() != null && record.getTagaRows() != null
                && record.getTagaRows().stream().anyMatch(row -> Boolean.TRUE.equals(row.getIssuedForProcessing()))) {
            throw new IllegalArgumentException(
                    "This Fabric Inward record cannot be edited after a Taga has been issued for processing");
        }
        if (request.getChallanNo() == null || request.getChallanNo().isBlank()) {
            throw new IllegalArgumentException("P.S / Challan number is required");
        }
        if (request.getTaga() != null && !request.getTaga().isBlank()) {
            try {
                BigDecimal taga = new BigDecimal(request.getTaga().trim());
                if (taga.signum() < 0 || taga.stripTrailingZeros().scale() > 0) {
                    throw new IllegalArgumentException("Taga must be a non-negative whole number");
                }
            } catch (NumberFormatException exception) {
                throw new IllegalArgumentException("Taga must be a non-negative whole number");
            }
        }

        SizingSet sizingSet = sizingSetRepository.findById(request.getSizingSetId())
                .orElseThrow(() -> new IllegalArgumentException("Sizing set not found"));
        if ("DELETED".equalsIgnoreCase(sizingSet.getStatus())) {
            throw new IllegalArgumentException("The selected sizing set is deleted");
        }

        String requestedWeaverName = request.getWeaverName();
        if ((requestedWeaverName == null || requestedWeaverName.isBlank()) && request.getBeamInwardId() != null) {
            requestedWeaverName = beamInwardRepository.findById(request.getBeamInwardId())
                    .map(beam -> getWeaverName(beam.getStoredAt()))
                    .orElse(null);
        }
        String weaverName = normalizeWeaverName(requestedWeaverName);
        if (weaverName == null) {
            throw new IllegalArgumentException("Select a weaver assigned to a beam in Beam Inward");
        }
        List<BeamInward> allMatchingQualityBeams = beamInwardRepository.findAll().stream()
                .filter(beam -> !Boolean.TRUE.equals(beam.getArchived()))
                .filter(beam -> !"DELETED".equalsIgnoreCase(beam.getStatus()))
                .filter(beam -> beam.getSizingSet() != null
                        && normalizeQuality(sizingSet.getQuality())
                        .equals(normalizeQuality(beam.getSizingSet().getQuality())))
                .toList();
        List<BeamInward> selectedSetBeams = allMatchingQualityBeams.stream()
                .filter(beam -> sizingSet.getSizingSetId().equals(beam.getSizingSet().getSizingSetId()))
                .toList();
        if (selectedSetBeams.isEmpty()) {
            throw new IllegalArgumentException("The selected sizing set has no active beams");
        }
        List<BeamInward> matchingWeaverBeams = allMatchingQualityBeams.stream()
                .filter(beam -> weaverName.equals(normalizeWeaverName(getWeaverName(beam.getStoredAt()))))
                .toList();
        BigDecimal totalBeamMeters = matchingWeaverBeams.stream()
                .map(BeamInward::getMeter)
                .filter(meter -> meter != null)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean weaverAssignedToSelectedSet = selectedSetBeams.stream()
                .anyMatch(beam -> weaverName.equals(normalizeWeaverName(getWeaverName(beam.getStoredAt()))));
        if (!weaverAssignedToSelectedSet || matchingWeaverBeams.isEmpty() || totalBeamMeters.signum() <= 0) {
            throw new IllegalArgumentException("The selected weaver must have active beams in the selected sizing set and matching quality");
        }
        if (request.getBeamInwardId() != null) {
            boolean selectedBeamMatches = selectedSetBeams.stream()
                    .filter(beam -> request.getBeamInwardId().equals(beam.getBeamId()))
                    .anyMatch(beam -> weaverName.equals(normalizeWeaverName(getWeaverName(beam.getStoredAt()))));
            if (!selectedBeamMatches) {
                throw new IllegalArgumentException("The selected beam must belong to the selected sizing set and weaver");
            }
        }
        if (request.getMeter() == null || request.getMeter().signum() <= 0) {
            throw new IllegalArgumentException("Received meter must be greater than zero");
        }
        if (request.getFold() != null && request.getFold().signum() < 0) {
            throw new IllegalArgumentException("Fold must be zero or greater");
        }
        if (request.getPick() != null) validateRequiredPositive(request.getPick(), "Pick");
        if (request.getActualCount() != null) validateRequiredPositive(request.getActualCount(), "Count");
        if (request.getReedSpace() != null) validateRequiredPositive(request.getReedSpace(), "Reed space");

        record.setSizingSet(sizingSet);
        record.setWeftDispatchId(null);
        record.setBeamInwardId(request.getBeamInwardId());
        record.setInwardDate(request.getInwardDate() == null ? LocalDate.now() : request.getInwardDate());
        record.setSetNo(sizingSet.getSetNo());
        record.setChallanNo(request.getChallanNo().trim());
        record.setOrderNo(sizingSet.getOrder() == null ? null : sizingSet.getOrder().getOrderNo());
        record.setWeaverName(requestedWeaverName.trim().replaceAll("\\s+", " "));
        record.setWeavingUnit(null);
        record.setQuality(sizingSet.getQuality());
        record.setTaga(request.getTaga() == null ? null : request.getTaga().trim());
        record.setMeter(request.getMeter());
        record.setWeight(request.getWeight());
        if (request.getFold() != null) record.setFold(request.getFold());
        BigDecimal weightGramPerMeter = request.getWeight() == null
                ? null
                : request.getWeight().multiply(BigDecimal.valueOf(1000))
                        .divide(request.getMeter(), 3, RoundingMode.HALF_UP);
        record.setWeightGramPerMeter(weightGramPerMeter);
        if (request.getPick() != null) record.setPick(request.getPick());
        if (request.getActualCount() != null) record.setActualCount(request.getActualCount());
        if (request.getReedSpace() != null) record.setReedSpace(request.getReedSpace());
        List<FabricInwardTagaRow> tagaRows = new ArrayList<>();
        if (request.getTagaRows() != null) {
            for (FabricInwardFromWeaverDto.TagaRow row : request.getTagaRows()) {
                if (row == null) continue;
                boolean empty = (row.getTagaNo() == null || row.getTagaNo().isBlank())
                        && row.getMeter() == null && row.getWeight() == null && row.getGram() == null
                        && (row.getLNo() == null || row.getLNo().isBlank());
                if (empty) continue;
                FabricInwardTagaRow detail = new FabricInwardTagaRow();
                detail.setFabricInward(record);
                detail.setSrNo(tagaRows.size() + 1);
                detail.setTagaNo(row.getTagaNo() == null ? null : row.getTagaNo().trim());
                detail.setMeter(row.getMeter());
                detail.setWeight(row.getWeight());
                detail.setGram(row.getGram());
                detail.setLNo(row.getLNo() == null ? null : row.getLNo().trim());
                tagaRows.add(detail);
            }

        }
        if (record.getTagaRows() == null) record.setTagaRows(new ArrayList<>());
        record.getTagaRows().clear();
        record.getTagaRows().addAll(tagaRows);
        return repository.save(record);
    }

    private void validateRequiredPositive(BigDecimal value, String label) {
        if (value == null || value.signum() <= 0) {
            throw new IllegalArgumentException(label + " must be greater than zero");
        }
    }

    private String getWeaverName(String storedAt) {
        if (storedAt == null || storedAt.isBlank()) return null;
        String value = storedAt.trim();
        if (value.matches("(?i)^weaver\\s*\\(.+\\)$")) {
            return value.replaceFirst("(?i)^weaver\\s*\\(\\s*", "").replaceFirst("\\s*\\)$", "").trim();
        }
        if (value.matches("(?i)^.+\\(\\s*weaver\\s*\\)$")) {
            return value.replaceFirst("\\s*\\(\\s*(?i:weaver)\\s*\\)$", "").trim();
        }
        return null;
    }

    private String normalizeWeaverName(String name) {
        return name == null || name.isBlank() ? null
                : name.trim().replaceAll("\\s+", " ").toLowerCase(java.util.Locale.ROOT);
    }

    private String normalizeQuality(String quality) {
        return quality == null ? "" : quality.trim().replaceAll("\\s+", " ").toLowerCase(java.util.Locale.ROOT);
    }
}
