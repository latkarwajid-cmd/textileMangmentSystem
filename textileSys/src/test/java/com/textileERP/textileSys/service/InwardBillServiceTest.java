package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.InwardBillDto;
import com.textileERP.textileSys.model.InwardBill;
import com.textileERP.textileSys.repository.InwardBillRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InwardBillServiceTest {

    @Test
    void create_shouldSaveSameStateCgstAndSgstBill() {
        InwardBillRepository repository = mock(InwardBillRepository.class);
        when(repository.save(any(InwardBill.class))).thenAnswer(invocation -> invocation.getArgument(0));
        InwardBillDto request = request("27", "27");
        request.setTaxableAmount(new BigDecimal("1000.00"));
        request.setCgstAmount(new BigDecimal("25.00"));
        request.setSgstAmount(new BigDecimal("25.00"));
        request.setIgstAmount(BigDecimal.ZERO);
        request.setTotalAmount(new BigDecimal("1050.00"));

        InwardBill saved = new InwardBillService(repository).create(request);

        assertEquals("YARN", saved.getBillType());
        assertEquals(new BigDecimal("1050.00"), saved.getTotalAmount());
        assertEquals(LocalDate.of(2026, 11, 12), saved.getInwardDate());
    }

    @Test
    void create_shouldSaveInterstateIgstBill() {
        InwardBillRepository repository = mock(InwardBillRepository.class);
        when(repository.save(any(InwardBill.class))).thenAnswer(invocation -> invocation.getArgument(0));
        InwardBillDto request = request("27", "29");
        request.setTaxableAmount(new BigDecimal("1000.00"));
        request.setCgstAmount(BigDecimal.ZERO);
        request.setSgstAmount(BigDecimal.ZERO);
        request.setIgstAmount(new BigDecimal("50.00"));
        request.setTotalAmount(new BigDecimal("1050.00"));

        InwardBill saved = new InwardBillService(repository).create(request);

        assertEquals(new BigDecimal("50.00"), saved.getIgstAmount());
        assertEquals(BigDecimal.ZERO.setScale(2), saved.getCgstAmount());
    }

    @Test
    void create_shouldRejectIncorrectSameStateTaxAmounts() {
        InwardBillService service = new InwardBillService(mock(InwardBillRepository.class));
        InwardBillDto request = request("27", "27");
        request.setTaxableAmount(new BigDecimal("1000.00"));
        request.setCgstAmount(new BigDecimal("50.00"));
        request.setSgstAmount(BigDecimal.ZERO);
        request.setIgstAmount(BigDecimal.ZERO);
        request.setTotalAmount(new BigDecimal("1050.00"));

        IllegalArgumentException error = assertThrows(IllegalArgumentException.class, () -> service.create(request));

        assertEquals("Same-state bills must use 2.5% CGST and 2.5% SGST", error.getMessage());
    }

    private InwardBillDto request(String firmState, String partyState) {
        InwardBillDto request = new InwardBillDto();
        request.setBillType("YARN");
        request.setInwardDate(LocalDate.of(2026, 11, 12));
        request.setInvoiceDate(LocalDate.of(2026, 11, 12));
        request.setBillNo("Y-100");
        request.setPartyName("Supplier");
        request.setPartyStateCode(partyState);
        request.setFirmName("Textile Firm");
        request.setFirmStateCode(firmState);
        request.setLineItemsJson("[{\"description\":\"Yarn\"}]");
        return request;
    }
}
