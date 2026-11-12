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

@Service
public class InwardBillService {

    private final InwardBillRepository repository;

    public InwardBillService(InwardBillRepository repository) {
        this.repository = repository;
    }

    public List<InwardBill> getAll() {
        return repository.findAllByOrderByInwardBillIdDesc();
    }

    @Transactional
    public InwardBill create(InwardBillDto request) {
        if (request == null) throw new IllegalArgumentException("Bill details are required");
        requireText(request.getBillType(), "Select a bill type");
        requireText(request.getBillNo(), "Bill number is required");
        requireText(request.getPartyName(), "Select a party");
        requireText(request.getFirmName(), "Firm name is required");
        requireText(request.getLineItemsJson(), "Select at least one inward record");
        requireStateCode(request.getFirmStateCode(), "Firm state code is required");
        requireStateCode(request.getPartyStateCode(), "Party state code is required");

        BigDecimal taxable = nonNegative(request.getTaxableAmount(), "Taxable amount");
        BigDecimal cgst = nonNegative(request.getCgstAmount(), "CGST amount");
        BigDecimal sgst = nonNegative(request.getSgstAmount(), "SGST amount");
        BigDecimal igst = nonNegative(request.getIgstAmount(), "IGST amount");
        BigDecimal total = nonNegative(request.getTotalAmount(), "Total amount");
        boolean sameState = request.getFirmStateCode().trim().equals(request.getPartyStateCode().trim());
        BigDecimal expectedLocalTax = taxable.multiply(new BigDecimal("0.025"))
                .setScale(2, java.math.RoundingMode.HALF_UP);
        BigDecimal expectedInterstateTax = taxable.multiply(new BigDecimal("0.05"))
                .setScale(2, java.math.RoundingMode.HALF_UP);
        if (sameState && (igst.signum() != 0
                || cgst.compareTo(expectedLocalTax) != 0
                || sgst.compareTo(expectedLocalTax) != 0)) {
            throw new IllegalArgumentException("Same-state bills must use 2.5% CGST and 2.5% SGST");
        }
        if (!sameState && (cgst.signum() != 0 || sgst.signum() != 0
                || igst.compareTo(expectedInterstateTax) != 0)) {
            throw new IllegalArgumentException("Interstate bills must use 5% IGST");
        }
        if (total.compareTo(taxable.add(cgst).add(sgst).add(igst)) != 0) {
            throw new IllegalArgumentException("Total amount does not match taxable amount and GST");
        }

        InwardBill bill = new InwardBill();
        bill.setBillType(request.getBillType().trim());
        bill.setInwardDate(request.getInwardDate() == null ? LocalDate.now() : request.getInwardDate());
        bill.setInvoiceDate(request.getInvoiceDate() == null ? LocalDate.now() : request.getInvoiceDate());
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
        bill.setLineItemsJson(request.getLineItemsJson());
        bill.setTaxableAmount(taxable);
        bill.setCgstAmount(cgst);
        bill.setSgstAmount(sgst);
        bill.setIgstAmount(igst);
        bill.setTotalAmount(total);
        bill.setCreatedAt(LocalDateTime.now());
        return repository.save(bill);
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
