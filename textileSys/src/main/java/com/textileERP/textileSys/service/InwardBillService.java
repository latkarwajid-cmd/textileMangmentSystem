package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.InwardBillDto;
import com.textileERP.textileSys.model.InwardBill;
import com.textileERP.textileSys.repository.InwardBillRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import jakarta.persistence.EntityNotFoundException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashSet;
import java.util.Set;

@Service
public class InwardBillService {

    private final InwardBillRepository repository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public InwardBillService(InwardBillRepository repository) {
        this.repository = repository;
    }

    public List<InwardBill> getAll() {
        return repository.findAllByOrderByInwardBillIdDesc();
    }

    @Transactional
    public InwardBill create(InwardBillDto request) {
        return saveValidated(request, new InwardBill());
    }

    @Transactional
    public InwardBill update(Long id, InwardBillDto request) {
        if (id == null) throw new IllegalArgumentException("Bill id is required");
        InwardBill bill = repository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Inward bill not found: " + id));
        return saveValidated(request, bill);
    }

    @Transactional
    public void delete(Long id) {
        if (id == null || !repository.existsById(id)) {
            throw new EntityNotFoundException("Inward bill not found: " + id);
        }
        repository.deleteById(id);
    }

    private InwardBill saveValidated(InwardBillDto request, InwardBill bill) {
        if (request == null) throw new IllegalArgumentException("Bill details are required");
        requireText(request.getBillType(), "Select a bill type");
        requireText(request.getBillNo(), "Bill number is required");
        requireText(request.getPartyName(), "Select a party");
        requireText(request.getFirmName(), "Firm name is required");
        requireText(request.getLineItemsJson(), "Select at least one inward record");
        ensureInwardRecordsAvailable(request.getLineItemsJson(), bill.getInwardBillId());
        requireStateCode(request.getFirmStateCode(), "Firm state code is required");
        requireStateCode(request.getPartyStateCode(), "Party state code is required");

        BigDecimal taxable = nonNegative(request.getTaxableAmount(), "Taxable amount");
        BigDecimal cgst = nonNegative(request.getCgstAmount(), "CGST amount");
        BigDecimal sgst = nonNegative(request.getSgstAmount(), "SGST amount");
        BigDecimal igst = nonNegative(request.getIgstAmount(), "IGST amount");
        BigDecimal total = nonNegative(request.getTotalAmount(), "Total amount");
        BigDecimal gstRate = request.getGstRate() == null ? new BigDecimal("5") : request.getGstRate();
        if (gstRate.signum() < 0 || !java.util.List.of(0, 5, 12, 18).contains(gstRate.intValue())) {
            throw new IllegalArgumentException("GST rate must be 0%, 5%, 12% or 18%");
        }

        boolean sameState = request.getFirmStateCode().trim().equals(request.getPartyStateCode().trim());
        BigDecimal expectedLocalTax = taxable.multiply(gstRate).divide(new BigDecimal("200"), 2, java.math.RoundingMode.HALF_UP);
        BigDecimal expectedInterstateTax = taxable.multiply(gstRate).divide(new BigDecimal("100"), 2, java.math.RoundingMode.HALF_UP);
        if (sameState && (igst.signum() != 0
                || cgst.compareTo(expectedLocalTax) != 0
                || sgst.compareTo(expectedLocalTax) != 0)) {
            throw new IllegalArgumentException("Same-state bills must use 2.5% CGST and 2.5% SGST");
        }
        if (!sameState && (cgst.signum() != 0 || sgst.signum() != 0
                || igst.compareTo(expectedInterstateTax) != 0)) {
            throw new IllegalArgumentException("Interstate bills must use 5% IGST");
        }
        BigDecimal roundOff = request.getRoundOff() == null ? BigDecimal.ZERO : request.getRoundOff().setScale(2, java.math.RoundingMode.HALF_UP);
        if (total.compareTo(taxable.add(cgst).add(sgst).add(igst).add(roundOff)) != 0) {
            throw new IllegalArgumentException("Total amount does not match taxable amount and GST");
        }

        bill.setBillType(request.getBillType().trim());
        LocalDate invoiceDate = request.getInvoiceDate() == null ? LocalDate.now() : request.getInvoiceDate();
        bill.setInwardDate(invoiceDate);
        bill.setInvoiceDate(invoiceDate);
        bill.setBillNo(request.getBillNo().trim());
        bill.setPartyName(request.getPartyName().trim());
        bill.setPartyAddress(trimToNull(request.getPartyAddress()));
        bill.setPartyGstin(trimToNull(request.getPartyGstin()));
        bill.setPartyStateCode(request.getPartyStateCode().trim());
        bill.setFirmName(request.getFirmName().trim());
        bill.setFirmAddress(trimToNull(request.getFirmAddress()));
        bill.setFirmGstin(trimToNull(request.getFirmGstin()));
        bill.setFirmStateCode(request.getFirmStateCode().trim());
        bill.setBankDetails(trimToNull(request.getBankDetails()));
        bill.setBrokerName(trimToNull(request.getBrokerName()));
        bill.setCreditDays(request.getCreditDays());
        bill.setDueDate(request.getDueDate());
        bill.setTransportDetailsJson(request.getTransportDetailsJson());
        bill.setGstRate(gstRate);
        bill.setAddAmount(request.getAddAmount());
        bill.setLessAmount(request.getLessAmount());
        bill.setRoundOff(roundOff);
        bill.setLineItemsJson(request.getLineItemsJson());
        bill.setTaxableAmount(taxable);
        bill.setCgstAmount(cgst);
        bill.setSgstAmount(sgst);
        bill.setIgstAmount(igst);
        bill.setTotalAmount(total);
        if (bill.getCreatedAt() == null) bill.setCreatedAt(LocalDateTime.now());
        return repository.save(bill);
    }

    private void ensureInwardRecordsAvailable(String lineItemsJson, Long currentBillId) {
        Set<String> requestedSourceIds = extractSourceIds(lineItemsJson);
        if (requestedSourceIds.isEmpty()) return;
        for (InwardBill savedBill : repository.findAll()) {
            if (currentBillId != null && currentBillId.equals(savedBill.getInwardBillId())) continue;
            Set<String> billedSourceIds = extractSourceIds(savedBill.getLineItemsJson());
            Set<String> overlap = new HashSet<>(requestedSourceIds);
            overlap.retainAll(billedSourceIds);
            if (!overlap.isEmpty()) {
                throw new IllegalArgumentException("One or more inward records are already billed");
            }
        }
    }

    private Set<String> extractSourceIds(String lineItemsJson) {
        Set<String> sourceIds = new HashSet<>();
        try {
            JsonNode lines = objectMapper.readTree(lineItemsJson);
            if (lines != null && lines.isArray()) {
                for (JsonNode line : lines) {
                    if (line.hasNonNull("sourceId") && !line.get("sourceId").asText().isBlank()) {
                        sourceIds.add(line.get("sourceId").asText());
                    }
                }
            }
        } catch (Exception error) {
            throw new IllegalArgumentException("Invalid inward bill line items", error);
        }
        return sourceIds;
    }

    private void requireText(String value, String message) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException(message);
    }

    private void requireStateCode(String value, String message) {
        if (value == null || !value.trim().matches("\\d{2}")) {
            throw new IllegalArgumentException(message);
        }
    }

    private BigDecimal nonNegative(BigDecimal value, String label) {
        if (value == null || value.signum() < 0) {
            throw new IllegalArgumentException(label + " must be zero or greater");
        }
        return value.setScale(2, java.math.RoundingMode.HALF_UP);
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
