package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.YarnWeavingReturnDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.YarnWeavingReturn;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.YarnWeavingReturnRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

@Service
public class YarnWeavingReturnService {

    private final YarnWeavingReturnRepository repository;
    private final BeamInwardRepository beamInwardRepository;

    public YarnWeavingReturnService(
            YarnWeavingReturnRepository repository,
            BeamInwardRepository beamInwardRepository) {
        this.repository = repository;
        this.beamInwardRepository = beamInwardRepository;
    }

    public List<YarnWeavingReturn> getAll() {
        return repository.findAllByOrderByYarnWeavingReturnIdDesc();
    }

    @Transactional
    public YarnWeavingReturn create(YarnWeavingReturnDto request) {
        if (request == null || request.getBeamInwardId() == null) {
            throw new IllegalArgumentException("Select a beam for the yarn return");
        }
        if (request.getYarnCount() == null || request.getYarnCount().isBlank()) {
            throw new IllegalArgumentException("Yarn count is required");
        }
        if (request.getWeightKg() == null || request.getWeightKg().signum() <= 0) {
            throw new IllegalArgumentException("Returned weight must be greater than zero");
        }

        BeamInward beam = beamInwardRepository.findById(request.getBeamInwardId())
                .orElseThrow(() -> new IllegalArgumentException("Beam not found"));
        if (Boolean.TRUE.equals(beam.getArchived())
                || "DELETED".equalsIgnoreCase(beam.getStatus())) {
            throw new IllegalArgumentException("The selected beam is deleted");
        }
        String weaverName = getWeaverName(beam.getStoredAt());
        if (weaverName == null) {
            throw new IllegalArgumentException("The selected beam has no assigned weaver");
        }

        YarnWeavingReturn record = new YarnWeavingReturn();
        record.setBeamInwardId(beam.getBeamId());
        record.setWeaverName(weaverName);
        record.setYarnCount(request.getYarnCount().trim());
        record.setReturnDate(request.getReturnDate() == null ? LocalDate.now() : request.getReturnDate());
        record.setWeightKg(request.getWeightKg());
        record.setRemark(request.getRemark() == null || request.getRemark().isBlank()
                ? null
                : request.getRemark().trim());
        return repository.save(record);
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
        if (value.matches("(?i)^weaver\\s*[:–-]\\s*.+$")) {
            return value.replaceFirst("(?i)^weaver\\s*[:–-]\\s*", "").trim();
        }
        return null;
    }
}
