package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.YarnWeavingReturnDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.YarnWeavingReturn;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.YarnWeavingReturnRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class YarnWeavingReturnServiceTest {

    @Test
    void create_shouldSaveIndependentReturnLinkedToAssignedBeam() {
        YarnWeavingReturnRepository repository = mock(YarnWeavingReturnRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        BeamInward beam = new BeamInward();
        beam.setBeamId(12L);
        beam.setStoredAt("Weaver (KALAWANT)");
        beam.setStatus("In Stock");
        when(beamRepository.findById(12L)).thenReturn(Optional.of(beam));
        when(repository.save(any(YarnWeavingReturn.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        YarnWeavingReturnDto request = new YarnWeavingReturnDto();
        request.setBeamInwardId(12L);
        request.setYarnCount("40s Cotton");
        request.setReturnDate(LocalDate.of(2026, 11, 12));
        request.setWeightKg(new BigDecimal("3.250"));

        YarnWeavingReturn saved = new YarnWeavingReturnService(repository, beamRepository).create(request);

        assertEquals(12L, saved.getBeamInwardId());
        assertEquals("KALAWANT", saved.getWeaverName());
        assertEquals("40s Cotton", saved.getYarnCount());
        assertEquals(new BigDecimal("3.250"), saved.getWeightKg());
        verify(repository).save(saved);
    }

    @Test
    void create_shouldRejectBeamWithoutAssignedWeaver() {
        YarnWeavingReturnRepository repository = mock(YarnWeavingReturnRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        BeamInward beam = new BeamInward();
        beam.setBeamId(12L);
        beam.setStoredAt("Warehouse");
        when(beamRepository.findById(12L)).thenReturn(Optional.of(beam));

        YarnWeavingReturnDto request = new YarnWeavingReturnDto();
        request.setBeamInwardId(12L);
        request.setYarnCount("40s Cotton");
        request.setWeightKg(BigDecimal.ONE);

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
                () -> new YarnWeavingReturnService(repository, beamRepository).create(request));

        assertEquals("The selected beam has no assigned weaver", error.getMessage());
    }
}
