package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.OpenFabricOrderConversionDto;
import com.textileERP.textileSys.model.FabricOrder;
import com.textileERP.textileSys.model.Parties;
import com.textileERP.textileSys.model.Tickits;
import com.textileERP.textileSys.repository.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FabricOrderConversionTest {

    @Mock private FabricOrderRepository fabricOrderRepository;
    @Mock private PartiesRepository partiesRepository;
    @Mock private YarnCountRepository yarnCountRepository;
    @Mock private TickitsRepository tickitsRepository;
    @Mock private SizingSetRepository sizingSetRepository;
    @Mock private SizingYarnInwardRepository sizingYarnInwardRepository;
    @Mock private BeamInwardRepository beamInwardRepository;
    @Mock private WeftDispatchRepository weftDispatchRepository;
    @Mock private YarnInwardRepository yarnInwardRepository;
    @Mock private YarnOutDyeingRepository yarnOutDyeingRepository;
    @Mock private YarnReceiveDyeingRepository yarnReceiveDyeingRepository;
    @Mock private EntityManager entityManager;
    @Mock private RewindingIssueRepository rewindingIssueRepository;
    @Mock private RewindingYarnReceiveRepository rewindingYarnReceiveRepository;
    @InjectMocks private FabricOrderService service;

    private FabricOrder source;

    @BeforeEach
    void setUp() {
        source = new FabricOrder();
        source.setOrderId(1L);
        source.setOrderNo("OP-001");
        source.setOpenOrder(true);
        source.setOrderedMeters(new BigDecimal("1000.000"));
        source.setOrderDate(LocalDate.of(2026, 11, 1));
        source.setTaga(new BigDecimal("12"));
    }

    @Test
    void convertCreatesSeparateOrdersAndKeepsOpenOrderAsHistory() {
        when(fabricOrderRepository.findById(1L)).thenReturn(Optional.of(source));
        when(fabricOrderRepository.findBySourceOpenOrderId(1L)).thenReturn(List.of());
        when(fabricOrderRepository.existsActiveByOrderNoIgnoreCase(any())).thenReturn(false);
        when(partiesRepository.findById(2L)).thenReturn(Optional.of(party(2L)));
        when(partiesRepository.findById(3L)).thenReturn(Optional.of(party(3L)));
        AtomicLong nextId = new AtomicLong(10L);
        when(fabricOrderRepository.save(any(FabricOrder.class))).thenAnswer(invocation -> {
            FabricOrder saved = invocation.getArgument(0);
            if (saved.getOrderId() == null) saved.setOrderId(nextId.getAndIncrement());
            return saved;
        });
        OpenFabricOrderConversionDto request = new OpenFabricOrderConversionDto();
        request.setOrderDate(LocalDate.of(2026, 11, 13));
        request.setAllocations(List.of(
                allocation("FO-100", 2L, "300"),
                allocation("FO-101", 3L, "500")));

        List<FabricOrder> converted = service.convertOpenOrder(1L, request);

        assertEquals(2, converted.size());
        assertEquals(new BigDecimal("300"), converted.get(0).getOrderedMeters());
        assertEquals(2L, converted.get(0).getParty().getPartyId());
        assertEquals(source.getOrderId(), converted.get(0).getSourceOpenOrderId());
        assertEquals(new BigDecimal("12"), converted.get(0).getTaga());
        assertEquals("OP-001", source.getOrderNo());
        assertEquals("PARTIALLY_CONVERTED", source.getStatus());
        verify(fabricOrderRepository).save(source);
    }

    @Test
    void convertRejectsAllocationsAboveOpenOrderMeters() {
        when(fabricOrderRepository.findById(1L)).thenReturn(Optional.of(source));
        OpenFabricOrderConversionDto request = new OpenFabricOrderConversionDto();
        request.setAllocations(List.of(allocation("FO-100", 2L, "1000.001")));

        IllegalArgumentException error = assertThrows(
                IllegalArgumentException.class, () -> service.convertOpenOrder(1L, request));

        assertEquals("Allocated meters exceed the remaining open order quantity of 1000 m", error.getMessage());
    }

    @Test
    void orderDetailsReturnsTheTickitLinkedToTheFabricOrder() {
        Tickits tickit = new Tickits();
        tickit.setTickitId(17L);
        FabricOrder order = new FabricOrder();
        order.setOrderId(5L);
        order.setOrderNo("FO-005");
        order.setTickit(tickit);
        when(fabricOrderRepository.findActiveByOrderNoIgnoreCase("FO-005")).thenReturn(Optional.of(order));

        assertEquals(17L, service.getOrderDetailsByOrderNo("FO-005").getTickitId());
    }

    private OpenFabricOrderConversionDto.Allocation allocation(String orderNo, Long partyId, String meters) {
        OpenFabricOrderConversionDto.Allocation allocation = new OpenFabricOrderConversionDto.Allocation();
        allocation.setOrderNo(orderNo);
        allocation.setPartyId(partyId);
        allocation.setOrderedMeters(new BigDecimal(meters));
        return allocation;
    }

    private Parties party(Long id) {
        Parties party = new Parties();
        party.setPartyId(id);
        party.setPartyName("Party " + id);
        return party;
    }
}
