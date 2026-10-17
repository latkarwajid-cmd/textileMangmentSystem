package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricProcessingIssueDto;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.FabricInwardTagaRow;
import com.textileERP.textileSys.model.FabricProcessingIssue;
import com.textileERP.textileSys.model.FabricProcessingIssueLine;
import com.textileERP.textileSys.model.FabricProcessingReceiptLine;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.FabricProcessingIssueRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptLineRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FabricProcessingIssueServiceTest {

    @Test
    void create_shouldIssueOnlySelectedTagasAndDeductTheirStockFromInward() {
        SizingSet set = new SizingSet();
        set.setSizingSetId(10L);
        set.setSetNo("SET-010");
        set.setStatus("ACTIVE");

        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(20L);
        inward.setSizingSet(set);
        inward.setSetNo("SET-010");
        inward.setChallanNo("CH-20");
        inward.setTaga("2");
        inward.setMeter(new BigDecimal("30"));
        inward.setWeight(new BigDecimal("3"));
        inward.setTagaRows(new ArrayList<>(List.of(
                taga(101L, 1, "T-1", "10", "1"),
                taga(102L, 2, "T-2", "20", "2")
        )));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        FabricProcessingIssueRepository issueRepository = mock(FabricProcessingIssueRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        when(sizingSetRepository.findById(10L)).thenReturn(Optional.of(set));
        when(inwardRepository.findById(20L)).thenReturn(Optional.of(inward));
        when(issueRepository.save(any(FabricProcessingIssue.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingIssueDto.Line lineRequest = new FabricProcessingIssueDto.Line();
        lineRequest.setSourceInwardId(20L);
        lineRequest.setTagaRowIds(List.of(102L));
        FabricProcessingIssueDto request = new FabricProcessingIssueDto();
        request.setSizingSetId(10L);
        request.setProcessName("Dyeing");
        request.setProcessingChallanNo("PROC-100");
        request.setLines(List.of(lineRequest));

        FabricProcessingIssueService service = new FabricProcessingIssueService(
                issueRepository, inwardRepository, sizingSetRepository, receiptLineRepository
        );
        FabricProcessingIssue result = service.create(request);

        assertEquals(1, result.getLines().size());
        assertEquals(102L, result.getLines().get(0).getSourceTagaRowId());
        assertEquals("T-2", result.getLines().get(0).getTagaNo());
        assertTrue(inward.getTagaRows().get(1).getIssuedForProcessing());
        assertFalse(inward.getTagaRows().get(0).getIssuedForProcessing());
        assertEquals("1", inward.getTaga());
        assertEquals(new BigDecimal("10"), inward.getMeter());
        assertEquals(new BigDecimal("1"), inward.getWeight());
        assertEquals("Dyeing", result.getProcessName());
        assertEquals("PROC-100", result.getProcessingChallanNo());
        IllegalArgumentException duplicateIssue = assertThrows(
                IllegalArgumentException.class, () -> service.create(request)
        );
        assertTrue(duplicateIssue.getMessage().contains("already been issued"));
    }

    @Test
    void delete_shouldRestoreTagaAndQuantitiesAndSoftDeleteIssue() {
        SizingSet set = new SizingSet();
        set.setSizingSetId(10L);
        set.setSetNo("SET-010");

        FabricInwardTagaRow row = taga(101L, 1, "T-1", "10", "1");
        row.setIssuedForProcessing(true);
        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(20L);
        inward.setSizingSet(set);
        inward.setTaga("1");
        inward.setMeter(new BigDecimal("10"));
        inward.setWeight(new BigDecimal("1"));
        inward.setTagaRows(new ArrayList<>(List.of(row)));

        FabricProcessingIssueLine line = new FabricProcessingIssueLine();
        line.setSourceInwardId(20L);
        line.setSourceTagaRowId(101L);
        line.setTaga(BigDecimal.ONE);
        line.setMeter(new BigDecimal("10"));
        line.setWeight(new BigDecimal("1"));

        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(5L);
        issue.setDeleted(false);
        issue.setLines(List.of(line));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        FabricProcessingIssueRepository issueRepository = mock(FabricProcessingIssueRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issue));
        when(inwardRepository.findById(20L)).thenReturn(Optional.of(inward));

        FabricProcessingIssueService service = new FabricProcessingIssueService(
                issueRepository, inwardRepository, sizingSetRepository, receiptLineRepository
        );
        service.delete(5L);

        assertTrue(issue.getDeleted());
        assertFalse(row.getIssuedForProcessing());
        assertEquals("2", inward.getTaga());
        assertEquals(new BigDecimal("20"), inward.getMeter());
        assertEquals(new BigDecimal("2"), inward.getWeight());
        verify(inwardRepository).save(inward);
        verify(issueRepository).save(issue);
    }

    @Test
    void delete_shouldRejectIssueWhenAnyTagaHasBeenReceived() {
        FabricProcessingIssueLine line = new FabricProcessingIssueLine();
        line.setFabricProcessingIssueLineId(101L);
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(5L);
        issue.setDeleted(false);
        issue.setLines(List.of(line));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        FabricProcessingIssueRepository issueRepository = mock(FabricProcessingIssueRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issue));
        when(receiptLineRepository.existsBySourceIssueLineIdIn(List.of(101L))).thenReturn(true);

        FabricProcessingIssueService service = new FabricProcessingIssueService(
                issueRepository, inwardRepository, sizingSetRepository, receiptLineRepository
        );
        IllegalArgumentException error = assertThrows(
                IllegalArgumentException.class, () -> service.delete(5L)
        );

        assertTrue(error.getMessage().contains("after a Taga has been received"));
    }

    @Test
    void update_shouldRestoreAndRemoveUnselectedTagaWhileKeepingSelectedTaga() {
        FabricInwardTagaRow removedRow = taga(101L, 1, "T-1", "10", "1");
        removedRow.setIssuedForProcessing(true);
        FabricInwardTagaRow keptRow = taga(102L, 2, "T-2", "20", "2");
        keptRow.setIssuedForProcessing(true);
        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(20L);
        inward.setTaga("0");
        inward.setMeter(BigDecimal.ZERO);
        inward.setWeight(BigDecimal.ZERO);
        inward.setTagaRows(new ArrayList<>(List.of(removedRow, keptRow)));

        FabricProcessingIssueLine removedLine = issueLine(301L, 101L, 10, 1);
        FabricProcessingIssueLine keptLine = issueLine(302L, 102L, 20, 2);
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(5L);
        issue.setProcessName("Dyeing");
        issue.setDeleted(false);
        issue.setLines(new ArrayList<>(List.of(removedLine, keptLine)));

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        FabricProcessingIssueRepository issueRepository = mock(FabricProcessingIssueRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issue));
        when(inwardRepository.findById(20L)).thenReturn(Optional.of(inward));
        when(issueRepository.save(any(FabricProcessingIssue.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingIssueDto request = new FabricProcessingIssueDto();
        request.setProcessName("Dyeing");
        request.setProcessingChallanNo("PROC-UPDATED");
        request.setIssueDate(LocalDate.of(2026, 10, 15));
        request.setRetainedIssueLineIds(List.of(302L));

        FabricProcessingIssueService service = new FabricProcessingIssueService(
                issueRepository, inwardRepository, sizingSetRepository, receiptLineRepository
        );
        FabricProcessingIssue updated = service.update(5L, request);

        assertEquals(List.of(302L), updated.getLines().stream()
                .map(FabricProcessingIssueLine::getFabricProcessingIssueLineId).toList());
        assertFalse(removedRow.getIssuedForProcessing());
        assertTrue(keptRow.getIssuedForProcessing());
        assertEquals("1", inward.getTaga());
        assertEquals(new BigDecimal("10"), inward.getMeter());
        assertEquals(new BigDecimal("1"), inward.getWeight());
        assertEquals("PROC-UPDATED", updated.getProcessingChallanNo());
        verify(inwardRepository).save(inward);
    }

    @Test
    void update_shouldRemoveReceivedTagaAndItsReceiptLink() {
        FabricProcessingIssueLine line = issueLine(301L, 101L, 10, 1);
        FabricInwardTagaRow row = taga(101L, 1, "T-1", "10", "1");
        row.setIssuedForProcessing(true);
        FabricInwardFromWeaver inward = new FabricInwardFromWeaver();
        inward.setFabricInwardId(20L);
        inward.setTaga("0");
        inward.setMeter(BigDecimal.ZERO);
        inward.setWeight(BigDecimal.ZERO);
        inward.setTagaRows(new ArrayList<>(List.of(row)));
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(5L);
        issue.setProcessName("Dyeing");
        issue.setDeleted(false);
        issue.setLines(new ArrayList<>(List.of(line)));
        FabricProcessingReceiptLine receiptLine = new FabricProcessingReceiptLine();
        receiptLine.setFabricProcessingReceiptLineId(401L);
        receiptLine.setSourceIssueLineId(301L);

        FabricInwardFromWeaverRepository inwardRepository = mock(FabricInwardFromWeaverRepository.class);
        FabricProcessingIssueRepository issueRepository = mock(FabricProcessingIssueRepository.class);
        SizingSetRepository sizingSetRepository = mock(SizingSetRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        when(issueRepository.findById(5L)).thenReturn(Optional.of(issue));
        when(receiptLineRepository.findBySourceIssueLineId(301L)).thenReturn(Optional.of(receiptLine));
        when(inwardRepository.findById(20L)).thenReturn(Optional.of(inward));
        when(issueRepository.save(any(FabricProcessingIssue.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingIssueDto request = new FabricProcessingIssueDto();
        request.setProcessName("Dyeing");
        request.setProcessingChallanNo("PROC-1");
        request.setRetainedIssueLineIds(List.of());

        FabricProcessingIssueService service = new FabricProcessingIssueService(
                issueRepository, inwardRepository, sizingSetRepository, receiptLineRepository
        );
        FabricProcessingIssue updated = service.update(5L, request);

        assertTrue(updated.getLines().isEmpty());
        assertFalse(row.getIssuedForProcessing());
        assertEquals("1", inward.getTaga());
        assertEquals(new BigDecimal("10"), inward.getMeter());
        assertEquals(new BigDecimal("1"), inward.getWeight());
        verify(receiptLineRepository).delete(receiptLine);
        verify(inwardRepository).save(inward);
    }

    private FabricProcessingIssueLine issueLine(Long lineId, Long tagaRowId, int meter, int weight) {
        FabricProcessingIssueLine line = new FabricProcessingIssueLine();
        line.setFabricProcessingIssueLineId(lineId);
        line.setSourceInwardId(20L);
        line.setSourceTagaRowId(tagaRowId);
        line.setTaga(BigDecimal.ONE);
        line.setMeter(BigDecimal.valueOf(meter));
        line.setWeight(BigDecimal.valueOf(weight));
        return line;
    }

    private FabricInwardTagaRow taga(Long id, int srNo, String tagaNo, String meter, String weight) {
        FabricInwardTagaRow row = new FabricInwardTagaRow();
        row.setFabricInwardTagaRowId(id);
        row.setSrNo(srNo);
        row.setTagaNo(tagaNo);
        row.setMeter(new BigDecimal(meter));
        row.setWeight(new BigDecimal(weight));
        row.setIssuedForProcessing(false);
        return row;
    }
}
