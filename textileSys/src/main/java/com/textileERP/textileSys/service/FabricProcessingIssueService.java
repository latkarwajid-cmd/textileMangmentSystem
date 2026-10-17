package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricProcessingIssueDto;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.FabricInwardTagaRow;
import com.textileERP.textileSys.model.FabricProcessingIssue;
import com.textileERP.textileSys.model.FabricProcessingIssueLine;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.FabricProcessingIssueRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptLineRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class FabricProcessingIssueService {

    private final FabricProcessingIssueRepository issueRepository;
    private final FabricInwardFromWeaverRepository inwardRepository;
    private final SizingSetRepository sizingSetRepository;
    private final FabricProcessingReceiptLineRepository receiptLineRepository;

    public FabricProcessingIssueService(
            FabricProcessingIssueRepository issueRepository,
            FabricInwardFromWeaverRepository inwardRepository,
            SizingSetRepository sizingSetRepository,
            FabricProcessingReceiptLineRepository receiptLineRepository) {
        this.issueRepository = issueRepository;
        this.inwardRepository = inwardRepository;
        this.sizingSetRepository = sizingSetRepository;
        this.receiptLineRepository = receiptLineRepository;
    }

    public List<FabricProcessingIssue> getAll() {
        return issueRepository.findAll().stream()
                .filter(issue -> !Boolean.TRUE.equals(issue.getDeleted()))
                .toList();
    }

    @Transactional
    public FabricProcessingIssue create(FabricProcessingIssueDto request) {
        if (request == null || request.getSizingSetId() == null) {
            throw new IllegalArgumentException("Select a sizing set");
        }
        if (request.getLines() == null || request.getLines().isEmpty()) {
            throw new IllegalArgumentException("Add at least one fabric inward row to the issue");
        }
        if (request.getProcessName() == null || request.getProcessName().isBlank()) {
            throw new IllegalArgumentException("Select a process name");
        }
        if (request.getProcessingChallanNo() == null || request.getProcessingChallanNo().isBlank()) {
            throw new IllegalArgumentException("Enter the processing challan number");
        }

        SizingSet sizingSet = sizingSetRepository.findById(request.getSizingSetId())
                .orElseThrow(() -> new IllegalArgumentException("Sizing set not found"));

        FabricProcessingIssue issue = new FabricProcessingIssue();
        issue.setSizingSet(sizingSet);
        issue.setSetNo(sizingSet.getSetNo());
        issue.setOrderNo(sizingSet.getOrder() == null ? null : sizingSet.getOrder().getOrderNo());
        issue.setProcessName(request.getProcessName().trim());
        issue.setProcessingChallanNo(request.getProcessingChallanNo().trim());
        issue.setDeleted(false);
        issue.setIssueDate(request.getIssueDate() == null ? LocalDate.now() : request.getIssueDate());
        issue.setLines(new ArrayList<>());

        boolean issuedAnyQuantity = false;
        for (FabricProcessingIssueDto.Line requestLine : request.getLines()) {
            if (requestLine == null || requestLine.getSourceInwardId() == null) {
                throw new IllegalArgumentException("Each issue row must reference a Fabric Inward record");
            }

            FabricInwardFromWeaver inward = inwardRepository.findById(requestLine.getSourceInwardId())
                    .orElseThrow(() -> new IllegalArgumentException("Fabric Inward source record not found"));
            if (Boolean.TRUE.equals(inward.getArchived())) {
                throw new IllegalArgumentException("A selected Fabric Inward record has been deleted");
            }
            if (!inward.getSizingSet().getSizingSetId().equals(sizingSet.getSizingSetId())) {
                throw new IllegalArgumentException("A selected Fabric Inward record does not belong to the selected Set No");
            }

            if (requestLine.getTagaRowIds() != null && !requestLine.getTagaRowIds().isEmpty()) {
                List<FabricInwardTagaRow> inwardTagaRows = inward.getTagaRows() == null
                        ? List.of() : inward.getTagaRows();
                BigDecimal availableTaga = parseAvailableTaga(inward.getTaga(), BigDecimal.ONE);
                BigDecimal availableMeter = value(inward.getMeter());
                BigDecimal availableWeight = value(inward.getWeight());
                for (Long tagaRowId : requestLine.getTagaRowIds()) {
                    FabricInwardTagaRow tagaRow = inwardTagaRows.stream()
                            .filter(row -> tagaRowId != null && tagaRowId.equals(row.getFabricInwardTagaRowId()))
                            .findFirst()
                            .orElseThrow(() -> new IllegalArgumentException(
                                    "A selected Taga does not belong to the selected Fabric Inward record"));
                    if (Boolean.TRUE.equals(tagaRow.getIssuedForProcessing())) {
                        throw new IllegalArgumentException("A selected Taga has already been issued for processing");
                    }

                    BigDecimal issueMeter = value(tagaRow.getMeter());
                    BigDecimal issueWeight = value(tagaRow.getWeight());
                    BigDecimal issueTaga = BigDecimal.ONE;
                    ensureWithinStock(issueTaga, availableTaga, "Taga");
                    ensureWithinStock(issueMeter, availableMeter, "Meter");
                    ensureWithinStock(issueWeight, availableWeight, "Weight");

                    FabricProcessingIssueLine line = new FabricProcessingIssueLine();
                    line.setIssue(issue);
                    line.setSourceInwardId(inward.getFabricInwardId());
                    line.setSourceTagaRowId(tagaRow.getFabricInwardTagaRowId());
                    line.setSourceChallanNo(inward.getChallanNo());
                    line.setSrNo(tagaRow.getSrNo());
                    line.setTagaNo(tagaRow.getTagaNo());
                    line.setLNo(tagaRow.getLNo());
                    line.setTaga(issueTaga);
                    line.setMeter(issueMeter);
                    line.setWeight(issueWeight);
                    line.setWeightGramPerMeter(inward.getWeightGramPerMeter());
                    line.setGram(tagaRow.getGram());
                    issue.getLines().add(line);

                    tagaRow.setIssuedForProcessing(true);
                    availableTaga = availableTaga.subtract(issueTaga);
                    availableMeter = availableMeter.subtract(issueMeter);
                    availableWeight = availableWeight.subtract(issueWeight);
                    issuedAnyQuantity = true;
                }
                inward.setTaga(availableTaga.stripTrailingZeros().toPlainString());
                inward.setMeter(availableMeter);
                inward.setWeight(availableWeight);
                inwardRepository.save(inward);
                continue;
            }

            BigDecimal issueTaga = nonNegative(requestLine.getTaga(), "Taga");
            if (issueTaga.stripTrailingZeros().scale() > 0) {
                throw new IllegalArgumentException("Taga issued must be a whole number");
            }
            BigDecimal issueMeter = nonNegative(requestLine.getMeter(), "Meter");
            BigDecimal issueWeight = nonNegative(requestLine.getWeight(), "Weight");
            if (issueTaga.signum() == 0 && issueMeter.signum() == 0 && issueWeight.signum() == 0) {
                continue;
            }

            BigDecimal availableTaga = parseAvailableTaga(inward.getTaga(), issueTaga);
            BigDecimal availableMeter = value(inward.getMeter());
            BigDecimal availableWeight = value(inward.getWeight());
            ensureWithinStock(issueTaga, availableTaga, "Taga");
            ensureWithinStock(issueMeter, availableMeter, "Meter");
            ensureWithinStock(issueWeight, availableWeight, "Weight");

            FabricProcessingIssueLine line = new FabricProcessingIssueLine();
            line.setIssue(issue);
            line.setSourceInwardId(inward.getFabricInwardId());
            line.setSourceChallanNo(inward.getChallanNo());
            line.setTaga(issueTaga);
            line.setMeter(issueMeter);
            line.setWeight(issueWeight);
            line.setWeightGramPerMeter(inward.getWeightGramPerMeter());
            issue.getLines().add(line);

            if (issueTaga.signum() > 0) {
                inward.setTaga(availableTaga.subtract(issueTaga).stripTrailingZeros().toPlainString());
            }
            inward.setMeter(availableMeter.subtract(issueMeter));
            inward.setWeight(availableWeight.subtract(issueWeight));
            // Gram per meter is a rate and remains the same when stock is issued.
            inwardRepository.save(inward);
            issuedAnyQuantity = true;
        }

        if (!issuedAnyQuantity) {
            throw new IllegalArgumentException("Enter a positive Taga, Meter, or Weight quantity to issue");
        }
        return issueRepository.save(issue);
    }

    @Transactional
    public FabricProcessingIssue update(Long issueId, FabricProcessingIssueDto request) {
        if (request == null || request.getProcessName() == null || request.getProcessName().isBlank()) {
            throw new IllegalArgumentException("Select a process name");
        }
        if (request.getProcessingChallanNo() == null || request.getProcessingChallanNo().isBlank()) {
            throw new IllegalArgumentException("Enter the processing challan number");
        }
        FabricProcessingIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new IllegalArgumentException("Fabric processing history record not found"));
        if (Boolean.TRUE.equals(issue.getDeleted())) {
            throw new IllegalArgumentException("Fabric processing history record has been deleted");
        }
        String processName = request.getProcessName().trim();
        issue.setProcessName(processName);
        issue.setProcessingChallanNo(request.getProcessingChallanNo().trim());
        if (request.getIssueDate() != null) {
            issue.setIssueDate(request.getIssueDate());
        }

        if (request.getRetainedIssueLineIds() != null) {
            Set<Long> retainedIds = new HashSet<>(request.getRetainedIssueLineIds());
            if (retainedIds.size() != request.getRetainedIssueLineIds().size()) {
                throw new IllegalArgumentException("A Taga cannot be selected more than once");
            }
            Set<Long> existingIds = issue.getLines().stream()
                    .map(FabricProcessingIssueLine::getFabricProcessingIssueLineId)
                    .collect(java.util.stream.Collectors.toSet());
            if (!existingIds.containsAll(retainedIds)) {
                throw new IllegalArgumentException("A selected Taga does not belong to this processing record");
            }

            List<FabricProcessingIssueLine> removedLines = issue.getLines().stream()
                    .filter(line -> !retainedIds.contains(line.getFabricProcessingIssueLineId()))
                    .toList();
            for (FabricProcessingIssueLine line : removedLines) {
                if (line.getFabricProcessingIssueLineId() != null) {
                    receiptLineRepository.findBySourceIssueLineId(line.getFabricProcessingIssueLineId())
                            .ifPresent(receiptLineRepository::delete);
                }
                restoreIssuedLine(line);
            }
            issue.getLines().removeAll(removedLines);
            issue.getLines().forEach(line -> line.setIssue(issue));
        }

        receiptLineRepository.findAllBySourceIssueId(issueId).forEach(line -> {
            if (line.getReceipt() != null) {
                line.getReceipt().setProcessName(processName);
            }
        });
        return issueRepository.save(issue);
    }

    private void restoreIssuedLine(FabricProcessingIssueLine line) {
        FabricInwardFromWeaver inward = inwardRepository.findById(line.getSourceInwardId())
                .orElseThrow(() -> new IllegalStateException(
                        "Cannot restore Fabric Inward stock because its source record no longer exists"));
        if (Boolean.TRUE.equals(inward.getArchived())) {
            throw new IllegalStateException(
                    "Cannot restore Fabric Inward stock because its source record is deleted");
        }
        if (line.getSourceTagaRowId() != null) {
            FabricInwardTagaRow tagaRow = (inward.getTagaRows() == null ? List.<FabricInwardTagaRow>of() : inward.getTagaRows())
                    .stream()
                    .filter(row -> line.getSourceTagaRowId().equals(row.getFabricInwardTagaRowId()))
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException(
                            "Cannot restore a processed Taga because its source row no longer exists"));
            tagaRow.setIssuedForProcessing(false);
        }
        BigDecimal availableTaga = parseAvailableTaga(inward.getTaga(), value(line.getTaga()));
        inward.setTaga(availableTaga.add(value(line.getTaga())).stripTrailingZeros().toPlainString());
        inward.setMeter(value(inward.getMeter()).add(value(line.getMeter())));
        inward.setWeight(value(inward.getWeight()).add(value(line.getWeight())));
        inwardRepository.save(inward);
    }

    @Transactional
    public void delete(Long issueId) {
        FabricProcessingIssue issue = issueRepository.findById(issueId)
                .orElseThrow(() -> new IllegalArgumentException("Fabric processing history record not found"));
        if (Boolean.TRUE.equals(issue.getDeleted())) {
            throw new IllegalArgumentException("Fabric processing history record has already been deleted");
        }
        List<Long> issueLineIds = issue.getLines().stream()
                .map(FabricProcessingIssueLine::getFabricProcessingIssueLineId)
                .filter(java.util.Objects::nonNull)
                .toList();
        if (!issueLineIds.isEmpty() && receiptLineRepository.existsBySourceIssueLineIdIn(issueLineIds)) {
            throw new IllegalArgumentException(
                    "Fabric processing cannot be deleted after a Taga has been received from the process");
        }

        for (FabricProcessingIssueLine line : issue.getLines()) {
            FabricInwardFromWeaver inward = inwardRepository.findById(line.getSourceInwardId())
                    .orElseThrow(() -> new IllegalStateException(
                            "Cannot restore Fabric Inward stock because its source record no longer exists"));
            if (Boolean.TRUE.equals(inward.getArchived())) {
                throw new IllegalStateException(
                        "Cannot restore Fabric Inward stock because its source record is deleted");
            }

            if (line.getSourceTagaRowId() != null) {
                FabricInwardTagaRow tagaRow = (inward.getTagaRows() == null ? List.<FabricInwardTagaRow>of() : inward.getTagaRows())
                        .stream()
                        .filter(row -> line.getSourceTagaRowId().equals(row.getFabricInwardTagaRowId()))
                        .findFirst()
                        .orElseThrow(() -> new IllegalStateException(
                                "Cannot restore a processed Taga because its source row no longer exists"));
                tagaRow.setIssuedForProcessing(false);
            }

            BigDecimal availableTaga = parseAvailableTaga(inward.getTaga(), value(line.getTaga()));
            inward.setTaga(availableTaga.add(value(line.getTaga())).stripTrailingZeros().toPlainString());
            inward.setMeter(value(inward.getMeter()).add(value(line.getMeter())));
            inward.setWeight(value(inward.getWeight()).add(value(line.getWeight())));
            inwardRepository.save(inward);
        }

        issue.setDeleted(true);
        issueRepository.save(issue);
    }

    private BigDecimal parseAvailableTaga(String taga, BigDecimal requestedTaga) {
        if (requestedTaga.signum() == 0) return BigDecimal.ZERO;
        try {
            return taga == null || taga.isBlank() ? BigDecimal.ZERO : new BigDecimal(taga.trim());
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("Taga in the Fabric Inward record must be numeric to issue a partial quantity");
        }
    }

    private BigDecimal nonNegative(BigDecimal amount, String field) {
        BigDecimal safeAmount = value(amount);
        if (safeAmount.signum() < 0) {
            throw new IllegalArgumentException(field + " cannot be negative");
        }
        return safeAmount;
    }

    private void ensureWithinStock(BigDecimal requested, BigDecimal available, String field) {
        if (requested.compareTo(available) > 0) {
            throw new IllegalArgumentException(field + " issued cannot exceed available stock (" + available + ")");
        }
    }

    private BigDecimal value(BigDecimal amount) {
        return amount == null ? BigDecimal.ZERO : amount;
    }
}
