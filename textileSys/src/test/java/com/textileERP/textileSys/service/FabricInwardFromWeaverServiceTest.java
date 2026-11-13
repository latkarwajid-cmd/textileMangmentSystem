package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricInwardFromWeaverDto;
import com.textileERP.textileSys.model.BeamInward;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.FabricInwardTagaRow;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FabricInwardFromWeaverServiceTest {

    @Test
    void create_shouldKeepSameQualityAndWeaverSeparateAcrossSizingSets() {
        SizingSet selectedSet = sizingSet(10L, "SET-010");
        SizingSet otherSet = sizingSet(11L, "SET-011");
        BeamInward selectedSetBeam = beam(100L, selectedSet, "Beam 1", "3000");
        FabricInwardFromWeaver otherSetInward = inward(200L, otherSet, "KALAWANT", "2990");

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        when(sizingSetRepository.findById(10L)).thenReturn(Optional.of(selectedSet));
        when(beamRepository.findAll()).thenReturn(List.of(selectedSetBeam));
        when(inwardRepository.findAll()).thenReturn(List.of(otherSetInward));
        when(inwardRepository.save(any(FabricInwardFromWeaver.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricInwardFromWeaverDto request = request(10L, "kalawant", "10");
        request.setWeight(new BigDecimal("2"));
        FabricInwardFromWeaver saved = service(inwardRepository, sizingSetRepository, beamRepository).create(request);

        assertEquals(10L, saved.getSizingSet().getSizingSetId());
        assertEquals("SET-010", saved.getSetNo());
        assertEquals("kalawant", saved.getWeaverName());
        assertEquals(new BigDecimal("200.000"), saved.getWeightGramPerMeter());
        assertNull(saved.getPick());
        assertNull(saved.getFold());
    }

    @Test
    void create_shouldAllowReceivedMetersAboveBeamAllocation() {
        SizingSet selectedSet = sizingSet(10L, "SET-010");
        SizingSet otherSet = sizingSet(11L, "SET-011");
        SizingSet differentQualitySet = sizingSet(12L, "SET-012");
        differentQualitySet.setQuality("OTHER QUALITY");
        BeamInward firstBeam = beam(100L, selectedSet, "Beam 1", "10");
        BeamInward secondBeam = beam(101L, selectedSet, "Beam 2", "10");
        BeamInward otherWeaverBeam = beam(102L, selectedSet, "Beam 3", "500");
        otherWeaverBeam.setStoredAt("Weaver (OTHER)");
        BeamInward sameWeaverOtherSetBeam = beam(103L, otherSet, "Beam 4", "30");
        BeamInward differentQualityBeam = beam(104L, differentQualitySet, "Beam 5", "1000");
        FabricInwardFromWeaver selectedSetExistingInward = inward(201L, selectedSet, "KALAWANT", "15");
        FabricInwardFromWeaver otherSetExistingInward = inward(202L, otherSet, "KALAWANT", "10");
        FabricInwardFromWeaver differentQualityInward = inward(203L, differentQualitySet, "KALAWANT", "500");

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        when(sizingSetRepository.findById(10L)).thenReturn(Optional.of(selectedSet));
        when(beamRepository.findAll()).thenReturn(List.of(
                firstBeam, secondBeam, otherWeaverBeam, sameWeaverOtherSetBeam, differentQualityBeam
        ));
        when(inwardRepository.findAll()).thenReturn(List.of(
                selectedSetExistingInward, otherSetExistingInward, differentQualityInward
        ));

        when(inwardRepository.save(any(FabricInwardFromWeaver.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricInwardFromWeaverDto request = request(10L, "KALAWANT", "26");
        request.setBeamInwardId(100L);
        request.setPick(new BigDecimal("36"));
        request.setActualCount(new BigDecimal("20"));
        request.setReedSpace(new BigDecimal("80"));
        request.setFold(new BigDecimal("2.5"));
        FabricInwardFromWeaver saved = service(inwardRepository, sizingSetRepository, beamRepository).create(request);

        assertEquals(new BigDecimal("26"), saved.getMeter());
        assertEquals(100L, saved.getBeamInwardId());
        assertEquals(new BigDecimal("36"), saved.getPick());
        assertEquals(new BigDecimal("2.5"), saved.getFold());
    }

    @Test
    void update_shouldPreserveLegacyCalculationFieldsWhenOmitted() {
        SizingSet selectedSet = sizingSet(10L, "SET-010");
        BeamInward selectedBeam = beam(100L, selectedSet, "Beam 1", "3000");
        FabricInwardFromWeaver existing = inward(200L, selectedSet, "KALAWANT", "10");
        existing.setPick(new BigDecimal("36"));
        existing.setActualCount(new BigDecimal("20"));
        existing.setReedSpace(new BigDecimal("80"));
        existing.setFold(new BigDecimal("2.5"));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        when(sizingSetRepository.findById(10L)).thenReturn(Optional.of(selectedSet));
        when(beamRepository.findAll()).thenReturn(List.of(selectedBeam));
        when(inwardRepository.findById(200L)).thenReturn(Optional.of(existing));
        when(inwardRepository.save(any(FabricInwardFromWeaver.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricInwardFromWeaver saved = service(inwardRepository, sizingSetRepository, beamRepository)
                .update(200L, request(10L, "KALAWANT", "12"));

        assertEquals(new BigDecimal("36"), saved.getPick());
        assertEquals(new BigDecimal("20"), saved.getActualCount());
        assertEquals(new BigDecimal("80"), saved.getReedSpace());
        assertEquals(new BigDecimal("2.5"), saved.getFold());
    }

    @Test
    void delete_shouldRejectInwardWithTagasIssuedForProcessing() {
        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(20L);
        FabricInwardTagaRow tagaRow = new FabricInwardTagaRow();
        tagaRow.setIssuedForProcessing(true);
        inward.setTagaRows(List.of(tagaRow));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        BeamInwardRepository beamRepository = mock(BeamInwardRepository.class);
        when(inwardRepository.findById(20L)).thenReturn(Optional.of(inward));

        FabricInwardFromWeaverService service = service(inwardRepository, sizingSetRepository, beamRepository);
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class, () -> service.delete(20L));

        assertEquals("This Fabric Inward record cannot be deleted while Taga is issued for processing", error.getMessage());
        verify(inwardRepository, never()).save(inward);
    }

    private FabricInwardFromWeaverService service(
            FabricInwardFromWeaverRepository inwardRepository,
            SizingSetRepository sizingSetRepository,
            BeamInwardRepository beamRepository) {
        return new FabricInwardFromWeaverService(inwardRepository, sizingSetRepository, beamRepository);
    }

    private FabricInwardFromWeaverDto request(Long sizingSetId, String weaverName, String meter) {
        FabricInwardFromWeaverDto request = new FabricInwardFromWeaverDto();
        request.setSizingSetId(sizingSetId);
        request.setWeaverName(weaverName);
        request.setChallanNo("CH-1");
        request.setMeter(new BigDecimal(meter));
        return request;
    }

    private SizingSet sizingSet(Long id, String setNo) {
        SizingSet set = new SizingSet();
        set.setSizingSetId(id);
        set.setSetNo(setNo);
        set.setQuality("SAME QUALITY");
        set.setStatus("ACTIVE");
        return set;
    }

    private BeamInward beam(Long id, SizingSet set, String beamNo, String meter) {
        BeamInward beam = new BeamInward();
        beam.setBeamId(id);
        beam.setSizingSet(set);
        beam.setBeamNo(beamNo);
        beam.setStoredAt("Weaver (KALAWANT)");
        beam.setMeter(new BigDecimal(meter));
        beam.setStatus("In Stock");
        return beam;
    }

    private FabricInwardFromWeaver inward(Long id, SizingSet set, String weaverName, String meter) {
        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(id);
        inward.setSizingSet(set);
        inward.setSetNo(set.getSetNo());
        inward.setWeaverName(weaverName);
        inward.setMeter(new BigDecimal(meter));
        inward.setArchived(false);
        return inward;
    }
}
