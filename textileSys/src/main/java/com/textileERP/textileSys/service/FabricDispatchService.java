package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricDispatchDto;
import com.textileERP.textileSys.model.FabricDispatch;
import com.textileERP.textileSys.model.FabricDispatchLine;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.model.FabricInwardTagaRow;
import com.textileERP.textileSys.model.FabricOrder;
import com.textileERP.textileSys.model.FabricProcessingReceiptLine;
import com.textileERP.textileSys.repository.FabricDispatchLineRepository;
import com.textileERP.textileSys.repository.FabricDispatchRepository;
import com.textileERP.textileSys.repository.FabricInwardFromWeaverRepository;
import com.textileERP.textileSys.repository.FabricOrderRepository;
import com.textileERP.textileSys.repository.FabricProcessingReceiptLineRepository;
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
public class FabricDispatchService {
    private static final String WEAVER = "WEAVER";
    private static final String PROCESSED = "PROCESSED";

    private final FabricDispatchRepository dispatchRepository;
    private final FabricDispatchLineRepository dispatchLineRepository;
    private final FabricOrderRepository orderRepository;
    private final FabricInwardFromWeaverRepository weaverRepository;
    private final FabricProcessingReceiptLineRepository processedLineRepository;

    public FabricDispatchService(FabricDispatchRepository dispatchRepository,
                                 FabricDispatchLineRepository dispatchLineRepository,
                                 FabricOrderRepository orderRepository,
                                 FabricInwardFromWeaverRepository weaverRepository,
                                 FabricProcessingReceiptLineRepository processedLineRepository) {
        this.dispatchRepository = dispatchRepository;
        this.dispatchLineRepository = dispatchLineRepository;
        this.orderRepository = orderRepository;
        this.weaverRepository = weaverRepository;
        this.processedLineRepository = processedLineRepository;
    }

    public List<Map<String, Object>> getAvailableStock(Long orderId, String source) {
        FabricOrder order = getOrder(orderId);
        String normalizedSource = normalizeSource(source);
        List<Map<String, Object>> stock = new ArrayList<>();
        if (WEAVER.equals(normalizedSource)) {
            for (FabricInwardFromWeaver inward : weaverRepository.findAll()) {
                if (!sameOrder(inward.getOrderNo(), order.getOrderNo())
                        || !sameQuality(inward.getQuality(), order.getQuality())) continue;
                if (inward.getTagaRows() == null) continue;
                for (FabricInwardTagaRow row : inward.getTagaRows()) {
                    if (row.getFabricInwardTagaRowId() != null
                            && !dispatchLineRepository.existsBySourceTypeAndSourceId(WEAVER, row.getFabricInwardTagaRowId())) {
                        stock.add(stockRow(WEAVER, row.getFabricInwardTagaRowId(), row.getTagaNo(), row.getMeter(),
                                row.getWeight(), row.getLNo(), inward.getWeavingUnit()));
                    }
                }
            }
        } else {
            for (FabricProcessingReceiptLine line : processedLineRepository.findAll()) {
                if (!sameOrder(line.getOrderNo(), order.getOrderNo())
                        || line.getFabricProcessingReceiptLineId() == null
                        || dispatchLineRepository.existsBySourceTypeAndSourceId(PROCESSED, line.getFabricProcessingReceiptLineId())) continue;
                stock.add(stockRow(PROCESSED, line.getFabricProcessingReceiptLineId(), line.getTagaNo(),
                        line.getReceivedMeter(), null, line.getLNo(), "Processed Fabric Warehouse"));
            }
        }
        return stock;
    }

    @Transactional
    public FabricDispatch create(FabricDispatchDto request) {
        if (request == null || request.getOrderId() == null) throw new IllegalArgumentException("Order is required");
        if (request.getLines() == null || request.getLines().isEmpty()) throw new IllegalArgumentException("Select at least one roll or Taga");
        FabricOrder order = getOrder(request.getOrderId());
        if (Boolean.TRUE.equals(order.getComplete()) || "COMPLETED".equalsIgnoreCase(order.getStatus())) {
            throw new IllegalArgumentException("This fabric order is already complete");
        }
        Set<String> selected = new HashSet<>();
        FabricDispatch dispatch = new FabricDispatch();
        dispatch.setOrder(order);
        dispatch.setDispatchDate(request.getDispatchDate() == null ? LocalDate.now() : request.getDispatchDate());
        dispatch.setChallanNo(clean(request.getChallanNo()));
        dispatch.setInvoiceNo(clean(request.getInvoiceNo()));
        dispatch.setVehicleNo(clean(request.getVehicleNo()));
        dispatch.setTransportPartyName(clean(request.getTransportPartyName()));
        BigDecimal totalMeters = BigDecimal.ZERO;
        BigDecimal totalWeight = BigDecimal.ZERO;

        for (FabricDispatchDto.Line requestLine : request.getLines()) {
            if (requestLine == null || requestLine.getSourceId() == null) throw new IllegalArgumentException("Invalid stock line");
            String source = normalizeSource(requestLine.getSourceType());
            String key = source + ":" + requestLine.getSourceId();
            if (!selected.add(key) || dispatchLineRepository.existsBySourceTypeAndSourceId(source, requestLine.getSourceId())) {
                throw new IllegalArgumentException("One of the selected rolls is already dispatched");
            }
            FabricDispatchLine line = new FabricDispatchLine();
            line.setDispatch(dispatch);
            line.setSourceType(source);
            line.setSourceId(requestLine.getSourceId());
            line.setTagaNo(requestLine.getTagaNo());
            line.setMeter(requiredPositive(requestLine.getMeter(), "Meter is required for every selected roll"));
            line.setWeight(requestLine.getWeight());
            line.setShade(clean(requestLine.getShade()));
            line.setWarehouseLocation(clean(requestLine.getWarehouseLocation()));
            dispatch.getLines().add(line);
            totalMeters = totalMeters.add(line.getMeter());
            totalWeight = totalWeight.add(line.getWeight() == null ? BigDecimal.ZERO : line.getWeight());
        }

        BigDecimal alreadyDispatched = order.getDispatchedMeters() == null ? BigDecimal.ZERO : order.getDispatchedMeters();
        BigDecimal newDispatched = alreadyDispatched.add(totalMeters);
        if (order.getOrderedMeters() != null && newDispatched.compareTo(order.getOrderedMeters()) > 0) {
            throw new IllegalArgumentException("Dispatch exceeds the remaining order quantity");
        }
        dispatch.setTotalMeters(totalMeters);
        dispatch.setTotalWeight(totalWeight);
        order.setDispatchedMeters(newDispatched);
        if (order.getOrderedMeters() != null && newDispatched.compareTo(order.getOrderedMeters()) >= 0) {
            order.setComplete(true);
            order.setStatus("COMPLETED");
        }
        orderRepository.save(order);
        return dispatchRepository.save(dispatch);
    }

    public List<FabricDispatch> getAll() {
        return dispatchRepository.findAll();
    }

    private FabricOrder getOrder(Long orderId) {
        return orderRepository.findById(orderId).orElseThrow(() -> new IllegalArgumentException("Fabric order not found"));
    }

    private String normalizeSource(String source) {
        String value = source == null ? WEAVER : source.trim().toUpperCase(Locale.ROOT);
        if (!WEAVER.equals(value) && !PROCESSED.equals(value)) throw new IllegalArgumentException("Invalid stock source");
        return value;
    }

    private boolean sameOrder(String first, String second) {
        return first != null && second != null && first.trim().equalsIgnoreCase(second.trim());
    }

    private boolean sameQuality(String first, String second) {
        return first == null || second == null || first.trim().equalsIgnoreCase(second.trim());
    }

    private Map<String, Object> stockRow(String source, Long sourceId, String tagaNo, BigDecimal meter,
                                         BigDecimal weight, String shade, String warehouseLocation) {
        Map<String, Object> row = new HashMap<>();
        row.put("sourceType", source);
        row.put("sourceId", sourceId);
        row.put("tagaNo", tagaNo);
        row.put("meter", meter);
        row.put("weight", weight);
        row.put("shade", shade);
        row.put("warehouseLocation", warehouseLocation);
        return row;
    }

    private BigDecimal requiredPositive(BigDecimal value, String message) {
        if (value == null || value.signum() <= 0) throw new IllegalArgumentException(message);
        return value;
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
