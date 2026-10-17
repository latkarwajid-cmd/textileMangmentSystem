package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricProcessingReceiptDto;
import com.textileERP.textileSys.model.FabricProcessingIssue;
import com.textileERP.textileSys.model.FabricProcessingIssueLine;
import com.textileERP.textileSys.model.FabricProcessingReceipt;
import com.textileERP.textileSys.model.FabricProcessingReceiptLine;
import com.textileERP.textileSys.repository.FabricProcessingIssueLineRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptLineRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptRepository;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class FabricProcessingReceiptService {

    private final FabricProcessingReceiptRepository receiptRepository;
    private final FabricProcessingReceiptLineRepository receiptLineRepository;
    private final FabricProcessingIssueLineRepository issueLineRepository;

    public FabricProcessingReceiptService(
            FabricProcessingReceiptRepository receiptRepository,
            FabricProcessingReceiptLineRepository receiptLineRepository,
            FabricProcessingIssueLineRepository issueLineRepository) {
        this.receiptRepository = receiptRepository;
        this.receiptLineRepository = receiptLineRepository;
        this.issueLineRepository = issueLineRepository;
    }

    public List<FabricProcessingReceipt> getAll() {
        return receiptRepository.findAll(Sort.by(Sort.Direction.DESC, "receiptDate", "fabricProcessingReceiptId"));
    }

    @Transactional
    public FabricProcessingReceipt create(FabricProcessingReceiptDto request) {
        if (request == null || request.getProcessName() == null || request.getProcessName().isBlank()) {
            throw new IllegalArgumentException("Select a process");
        }
        if (request.getLines() == null || request.getLines().isEmpty()) {
            throw new IllegalArgumentException("Select at least one Taga received from processing");
        }

        String processName = request.getProcessName().trim();
        String normalizedProcessName = processName.toLowerCase(Locale.ROOT);
        BigDecimal totalReceivedMeter = request.getReceivedMeter();
        boolean hasLineReceivedMeter = request.getLines().stream()
                .anyMatch(line -> line != null && line.getReceivedMeter() != null);
        if (hasLineReceivedMeter) {
            if (request.getLines().stream().anyMatch(line ->
                    line == null || line.getReceivedMeter() == null || line.getReceivedMeter().signum() <= 0)) {
                throw new IllegalArgumentException("Received meter must be greater than zero for every Taga");
            }
            BigDecimal lineReceivedMeterTotal = request.getLines().stream()
                    .map(FabricProcessingReceiptDto.Line::getReceivedMeter)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (totalReceivedMeter != null && totalReceivedMeter.compareTo(lineReceivedMeterTotal) != 0) {
                throw new IllegalArgumentException("Total received meter must equal the sum of Taga received meters");
            }
            totalReceivedMeter = lineReceivedMeterTotal;
        } else if (totalReceivedMeter == null || totalReceivedMeter.signum() <= 0) {
            throw new IllegalArgumentException("Received meter must be greater than zero");
        }
        Set<Long> selectedLineIds = new HashSet<>();
        FabricProcessingReceipt receipt = new FabricProcessingReceipt();
        receipt.setProcessName(processName);
        receipt.setReceiptDate(request.getReceiptDate() == null ? LocalDate.now() : request.getReceiptDate());
        receipt.setChallanNo(request.getChallanNo() == null || request.getChallanNo().isBlank()
                ? null : request.getChallanNo().trim());
        receipt.setReceivedMeter(totalReceivedMeter);
        receipt.setLines(new ArrayList<>());
        BigDecimal totalSentMeter = BigDecimal.ZERO;

        for (FabricProcessingReceiptDto.Line requestLine : request.getLines()) {
            if (requestLine == null || requestLine.getIssueLineId() == null) {
                throw new IllegalArgumentException("Each received Taga must reference a sent processing Taga");
            }
            if (!selectedLineIds.add(requestLine.getIssueLineId())) {
                throw new IllegalArgumentException("The same sent Taga cannot be selected twice");
            }
            FabricProcessingIssueLine issueLine = issueLineRepository.findById(requestLine.getIssueLineId())
                    .orElseThrow(() -> new IllegalArgumentException("Selected processing Taga was not found"));
            FabricProcessingIssue issue = issueLine.getIssue();
            if (issue == null || Boolean.TRUE.equals(issue.getDeleted())) {
                throw new IllegalArgumentException("Selected processing Taga is no longer available");
            }
            if (issue.getProcessName() == null
                    || !normalizedProcessName.equals(issue.getProcessName().trim().toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException("Selected Taga does not belong to the chosen process");
            }
            if (receiptLineRepository.existsBySourceIssueLineId(issueLine.getFabricProcessingIssueLineId())) {
                throw new IllegalArgumentException("This Taga has already been received from processing");
            }

            FabricProcessingReceiptLine receiptLine = new FabricProcessingReceiptLine();
            receiptLine.setReceipt(receipt);
            receiptLine.setSourceIssueId(issue.getFabricProcessingIssueId());
            receiptLine.setSourceIssueLineId(issueLine.getFabricProcessingIssueLineId());
            receiptLine.setSourceChallanNo(issueLine.getSourceChallanNo());
            receiptLine.setOrderNo(issue.getOrderNo());
            receiptLine.setSetNo(issue.getSetNo());
            receiptLine.setSrNo(issueLine.getSrNo());
            receiptLine.setTagaNo(issueLine.getTagaNo());
            receiptLine.setLNo(issueLine.getLNo());
            receiptLine.setSentMeter(issueLine.getMeter());
            receiptLine.setReceivedMeter(requestLine.getReceivedMeter());
            receipt.getLines().add(receiptLine);
            totalSentMeter = totalSentMeter.add(issueLine.getMeter() == null ? BigDecimal.ZERO : issueLine.getMeter());
        }

        if (totalReceivedMeter.compareTo(totalSentMeter) > 0) {
            throw new IllegalArgumentException("Total received meter cannot exceed the meter sent for processing");
        }

        return receiptRepository.save(receipt);
    }

    @Transactional
    public FabricProcessingReceipt update(Long receiptId, FabricProcessingReceiptDto request) {
        if (request == null || request.getReceiptDate() == null) {
            throw new IllegalArgumentException("Receipt date is required");
        }
        if (request.getReceivedMeter() == null || request.getReceivedMeter().signum() <= 0) {
            throw new IllegalArgumentException("Received meter must be greater than zero");
        }
        FabricProcessingReceipt receipt = receiptRepository.findById(receiptId)
                .orElseThrow(() -> new IllegalArgumentException("Process receipt record not found"));
        BigDecimal totalSentMeter = receipt.getLines().stream()
                .map(FabricProcessingReceiptLine::getSentMeter)
                .filter(value -> value != null)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (request.getReceivedMeter().compareTo(totalSentMeter) > 0) {
            throw new IllegalArgumentException("Total received meter cannot exceed the meter sent for processing");
        }
        if (request.getLines() != null && !request.getLines().isEmpty()) {
            if (request.getLines().size() != receipt.getLines().size()) {
                throw new IllegalArgumentException("Received meter must be supplied for every Taga in this receipt");
            }
            Map<Long, BigDecimal> receivedMetersByIssueLineId = new HashMap<>();
            for (FabricProcessingReceiptDto.Line line : request.getLines()) {
                if (line == null || line.getIssueLineId() == null
                        || line.getReceivedMeter() == null || line.getReceivedMeter().signum() <= 0
                        || receivedMetersByIssueLineId.put(line.getIssueLineId(), line.getReceivedMeter()) != null) {
                    throw new IllegalArgumentException("Enter a valid received meter for each Taga");
                }
            }
            BigDecimal lineReceivedMeterTotal = receivedMetersByIssueLineId.values().stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (request.getReceivedMeter().compareTo(lineReceivedMeterTotal) != 0) {
                throw new IllegalArgumentException("Total received meter must equal the sum of Taga received meters");
            }
            for (FabricProcessingReceiptLine line : receipt.getLines()) {
                BigDecimal receivedMeter = receivedMetersByIssueLineId.get(line.getSourceIssueLineId());
                if (receivedMeter == null) {
                    throw new IllegalArgumentException("Received Taga does not belong to this receipt");
                }
                line.setReceivedMeter(receivedMeter);
            }
        } else {
            receipt.getLines().forEach(line -> line.setReceivedMeter(null));
        }
        receipt.setReceiptDate(request.getReceiptDate());
        receipt.setChallanNo(request.getChallanNo() == null || request.getChallanNo().isBlank()
                ? null : request.getChallanNo().trim());
        receipt.setReceivedMeter(request.getReceivedMeter());
        return receiptRepository.save(receipt);
    }

    @Transactional
    public void delete(Long receiptId) {
        FabricProcessingReceipt receipt = receiptRepository.findById(receiptId)
                .orElseThrow(() -> new IllegalArgumentException("Process receipt record not found"));
        receiptRepository.delete(receipt);
    }
}
