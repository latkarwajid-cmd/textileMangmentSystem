package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricProcessingReceiptDto;
import com.textileERP.textileSys.model.FabricProcessingIssue;
import com.textileERP.textileSys.model.FabricProcessingIssueLine;
import com.textileERP.textileSys.model.FabricProcessingReceipt;
import com.textileERP.textileSys.model.FabricProcessingReceiptLine;
import com.textileERP.textileSys.repository.FabricProcessingIssueLineRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptLineRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FabricProcessingReceiptServiceTest {

    @Test
    void create_shouldRecordReceivedMeterDifferentFromSentMeter() {
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(12L);
        issue.setProcessName("Dyeing");
        issue.setSetNo("SET-4");
        issue.setOrderNo("ORD-8");
        issue.setDeleted(false);

        FabricProcessingIssueLine issueLine = new FabricProcessingIssueLine();
        issueLine.setFabricProcessingIssueLineId(34L);
        issueLine.setIssue(issue);
        issueLine.setSourceChallanNo("CH-7");
        issueLine.setSrNo(2);
        issueLine.setTagaNo("TG-02");
        issueLine.setLNo("L-1");
        issueLine.setMeter(new BigDecimal("100.000"));

        FabricProcessingReceiptDto.Line requestLine = new FabricProcessingReceiptDto.Line();
        requestLine.setIssueLineId(34L);
        FabricProcessingReceiptDto request = new FabricProcessingReceiptDto();
        request.setProcessName("Dyeing");
        request.setReceivedMeter(new BigDecimal("97.500"));
        request.setLines(List.of(requestLine));

        FabricProcessingReceiptRepository receiptRepository = mock(FabricProcessingReceiptRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        FabricProcessingIssueLineRepository issueLineRepository = mock(FabricProcessingIssueLineRepository.class);
        when(issueLineRepository.findById(34L)).thenReturn(Optional.of(issueLine));
        when(receiptLineRepository.existsBySourceIssueLineId(34L)).thenReturn(false);
        when(receiptRepository.save(any(FabricProcessingReceipt.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingReceiptService service = new FabricProcessingReceiptService(
                receiptRepository, receiptLineRepository, issueLineRepository
        );
        FabricProcessingReceipt saved = service.create(request);

        assertEquals(1, saved.getLines().size());
        assertEquals(new BigDecimal("97.500"), saved.getReceivedMeter());
        assertEquals(new BigDecimal("100.000"), saved.getLines().get(0).getSentMeter());
        assertNull(saved.getLines().get(0).getReceivedMeter());
        assertEquals("TG-02", saved.getLines().get(0).getTagaNo());
    }

    @Test
    void create_shouldPersistReceivedMeterForEachTaga() {
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setFabricProcessingIssueId(12L);
        issue.setProcessName("Dyeing");
        issue.setDeleted(false);

        FabricProcessingIssueLine issueLine = new FabricProcessingIssueLine();
        issueLine.setFabricProcessingIssueLineId(34L);
        issueLine.setIssue(issue);
        issueLine.setMeter(new BigDecimal("100.000"));

        FabricProcessingReceiptDto.Line requestLine = new FabricProcessingReceiptDto.Line();
        requestLine.setIssueLineId(34L);
        requestLine.setReceivedMeter(new BigDecimal("97.250"));
        FabricProcessingReceiptDto request = new FabricProcessingReceiptDto();
        request.setProcessName("Dyeing");
        request.setReceivedMeter(new BigDecimal("97.250"));
        request.setLines(List.of(requestLine));

        FabricProcessingReceiptRepository receiptRepository = mock(FabricProcessingReceiptRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        FabricProcessingIssueLineRepository issueLineRepository = mock(FabricProcessingIssueLineRepository.class);
        when(issueLineRepository.findById(34L)).thenReturn(Optional.of(issueLine));
        when(receiptLineRepository.existsBySourceIssueLineId(34L)).thenReturn(false);
        when(receiptRepository.save(any(FabricProcessingReceipt.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingReceiptService service = new FabricProcessingReceiptService(
                receiptRepository, receiptLineRepository, issueLineRepository
        );
        FabricProcessingReceipt saved = service.create(request);

        assertEquals(new BigDecimal("97.250"), saved.getReceivedMeter());
        assertEquals(new BigDecimal("97.250"), saved.getLines().get(0).getReceivedMeter());
    }

    @Test
    void update_shouldPersistPerTagaReceivedMetersAndAggregate() {
        FabricProcessingReceipt receipt = new FabricProcessingReceipt();
        FabricProcessingReceiptLine receiptLine = new FabricProcessingReceiptLine();
        receiptLine.setSourceIssueLineId(34L);
        receiptLine.setSentMeter(new BigDecimal("100.000"));
        receipt.getLines().add(receiptLine);

        FabricProcessingReceiptDto.Line requestLine = new FabricProcessingReceiptDto.Line();
        requestLine.setIssueLineId(34L);
        requestLine.setReceivedMeter(new BigDecimal("97.250"));
        FabricProcessingReceiptDto request = new FabricProcessingReceiptDto();
        request.setReceiptDate(java.time.LocalDate.of(2026, 10, 15));
        request.setReceivedMeter(new BigDecimal("97.250"));
        request.setLines(List.of(requestLine));

        FabricProcessingReceiptRepository receiptRepository = mock(FabricProcessingReceiptRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        FabricProcessingIssueLineRepository issueLineRepository = mock(FabricProcessingIssueLineRepository.class);
        when(receiptRepository.findById(anyLong())).thenReturn(Optional.of(receipt));
        when(receiptRepository.save(any(FabricProcessingReceipt.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        FabricProcessingReceiptService service = new FabricProcessingReceiptService(
                receiptRepository, receiptLineRepository, issueLineRepository
        );
        FabricProcessingReceipt saved = service.update(1L, request);

        assertEquals(new BigDecimal("97.250"), saved.getReceivedMeter());
        assertEquals(new BigDecimal("97.250"), saved.getLines().get(0).getReceivedMeter());
    }

    @Test
    void create_shouldRejectTagaThatHasAlreadyBeenReceived() {
        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setProcessName("Dyeing");
        issue.setDeleted(false);
        FabricProcessingIssueLine issueLine = new FabricProcessingIssueLine();
        issueLine.setFabricProcessingIssueLineId(34L);
        issueLine.setIssue(issue);

        FabricProcessingReceiptDto.Line requestLine = new FabricProcessingReceiptDto.Line();
        requestLine.setIssueLineId(34L);
        requestLine.setReceivedMeter(new BigDecimal("10"));
        FabricProcessingReceiptDto request = new FabricProcessingReceiptDto();
        request.setProcessName("Dyeing");
        request.setLines(List.of(requestLine));

        FabricProcessingReceiptRepository receiptRepository = mock(FabricProcessingReceiptRepository.class);
        FabricProcessingReceiptLineRepository receiptLineRepository = mock(FabricProcessingReceiptLineRepository.class);
        FabricProcessingIssueLineRepository issueLineRepository = mock(FabricProcessingIssueLineRepository.class);
        when(issueLineRepository.findById(34L)).thenReturn(Optional.of(issueLine));
        when(receiptLineRepository.existsBySourceIssueLineId(34L)).thenReturn(true);

        FabricProcessingReceiptService service = new FabricProcessingReceiptService(
                receiptRepository, receiptLineRepository, issueLineRepository
        );
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class, () -> service.create(request)
        );
        assertEquals("This Taga has already been received from processing", exception.getMessage());
    }
}
