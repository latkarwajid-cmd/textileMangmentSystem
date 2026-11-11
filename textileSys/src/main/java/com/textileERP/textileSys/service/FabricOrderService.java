package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.FabricOrderDto;
import com.textileERP.textileSys.dto.OrderDetailsDto;
import com.textileERP.textileSys.model.FabricOrder;
import com.textileERP.textileSys.model.Parties;
import com.textileERP.textileSys.model.RewindingIssue;
import com.textileERP.textileSys.model.Tickits;
import com.textileERP.textileSys.model.YarnCount;
import com.textileERP.textileSys.model.YarnOutDyeing;
import jakarta.persistence.EntityManager;
import com.textileERP.textileSys.repository.BeamInwardRepository;
import com.textileERP.textileSys.repository.FabricOrderRepository;
import com.textileERP.textileSys.repository.PartiesRepository;
import com.textileERP.textileSys.repository.RewindingIssueRepository;
import com.textileERP.textileSys.repository.RewindingYarnReceiveRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import com.textileERP.textileSys.repository.SizingYarnInwardRepository;
import com.textileERP.textileSys.repository.TickitsRepository;
import com.textileERP.textileSys.repository.WeftDispatchRepository;
import com.textileERP.textileSys.repository.YarnCountRepository;
import com.textileERP.textileSys.repository.YarnInwardRepository;
import com.textileERP.textileSys.repository.YarnOutDyeingRepository;
import com.textileERP.textileSys.repository.YarnReceiveDyeingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
public class FabricOrderService {

    private final FabricOrderRepository fabricOrderRepository;
    private final PartiesRepository partiesRepository;
    private final YarnCountRepository yarnCountRepository;
    private final TickitsRepository tickitsRepository;
    private final SizingSetRepository sizingSetRepository;
    private final SizingYarnInwardRepository sizingYarnInwardRepository;
    private final BeamInwardRepository beamInwardRepository;
    private final WeftDispatchRepository weftDispatchRepository;
    private final YarnInwardRepository yarnInwardRepository;
    private final YarnOutDyeingRepository yarnOutDyeingRepository;
    private final YarnReceiveDyeingRepository yarnReceiveDyeingRepository;
    private final EntityManager entityManager;
    private final RewindingIssueRepository rewindingIssueRepository;
    private final RewindingYarnReceiveRepository rewindingYarnReceiveRepository;

    public FabricOrderService(FabricOrderRepository fabricOrderRepository, PartiesRepository partiesRepository,
            YarnCountRepository yarnCountRepository, TickitsRepository tickitsRepository,
            SizingSetRepository sizingSetRepository, SizingYarnInwardRepository sizingYarnInwardRepository,
            BeamInwardRepository beamInwardRepository, WeftDispatchRepository weftDispatchRepository,
            YarnInwardRepository yarnInwardRepository, YarnOutDyeingRepository yarnOutDyeingRepository,
            YarnReceiveDyeingRepository yarnReceiveDyeingRepository, EntityManager entityManager,
            RewindingIssueRepository rewindingIssueRepository,
            RewindingYarnReceiveRepository rewindingYarnReceiveRepository) {
        this.fabricOrderRepository = fabricOrderRepository;
        this.partiesRepository = partiesRepository;
        this.yarnCountRepository = yarnCountRepository;
        this.tickitsRepository = tickitsRepository;
        this.sizingSetRepository = sizingSetRepository;
        this.sizingYarnInwardRepository = sizingYarnInwardRepository;
        this.beamInwardRepository = beamInwardRepository;
        this.weftDispatchRepository = weftDispatchRepository;
        this.yarnInwardRepository = yarnInwardRepository;
        this.yarnOutDyeingRepository = yarnOutDyeingRepository;
        this.yarnReceiveDyeingRepository = yarnReceiveDyeingRepository;
        this.entityManager = entityManager;
        this.rewindingIssueRepository = rewindingIssueRepository;
        this.rewindingYarnReceiveRepository = rewindingYarnReceiveRepository;
    }

    // Get all orders
    public List<FabricOrder> getAllOrders() {
        return fabricOrderRepository.findAll().stream()
                .filter(order -> !Boolean.TRUE.equals(order.getArchived()))
                .toList();
    }

    // Get by ID
    public FabricOrder getOrderById(Long id) {
        return fabricOrderRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Fabric order not found with id: " + id));
    }

    public OrderDetailsDto getOrderDetailsByOrderNo(String orderNo) {
        if (orderNo == null || orderNo.isBlank()) {
            throw new RuntimeException("Order number is required");
        }
        String clean = orderNo.trim();
        java.util.Optional<FabricOrder> orderOpt = fabricOrderRepository.findActiveByOrderNoIgnoreCase(clean);
        if (orderOpt.isEmpty()) {
            orderOpt = fabricOrderRepository.findActiveByOriginalOpenOrderNoIgnoreCase(clean);
        }
        if (orderOpt.isEmpty()) {
            try {
                Long id = Long.parseLong(clean);
                orderOpt = fabricOrderRepository.findById(id);
            } catch (NumberFormatException ignored) {}
        }
        if (orderOpt.isEmpty() && clean.toLowerCase().startsWith("order ")) {
            String sub = clean.substring(6).trim();
            orderOpt = fabricOrderRepository.findActiveByOrderNoIgnoreCase(sub);
        }
        FabricOrder order = orderOpt
                .orElseThrow(() -> new RuntimeException("Fabric order not found with order no: " + orderNo));

        OrderDetailsDto details = new OrderDetailsDto();
        details.setOrderId(order.getOrderId());
        details.setOrderNo(order.getOrderNo());
        details.setPartyId(order.getParty() != null ? order.getParty().getPartyId() : null);
        details.setCustomerName(order.getParty() != null ? order.getParty().getPartyName() : null);
        details.setQuality(order.getQuality());
        details.setLasa(order.getLasa());
        Integer totalEnds = parseTotalEnds(order.getQuality());
        details.setTotalEnds(totalEnds);
        details.setCone(parseCone(order.getQuality(), totalEnds));
        details.setCountId(order.getCount() != null ? order.getCount().getCountId() : null);
        details.setTickitId(order.getTickit() != null ? order.getTickit().getTickitId() : null);
        details.setStatus(order.getStatus());
        return details;
    }

    private Integer parseTotalEnds(String quality) {
        if (quality == null || quality.isBlank()) {
            return null;
        }
        java.util.regex.Matcher endsMatcher = java.util.regex.Pattern.compile("(?i)ends?\\s*[:=-]?\\s*(\\d+)").matcher(quality);
        if (endsMatcher.find()) {
            return Integer.parseInt(endsMatcher.group(1));
        }
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("\\b(\\d{4,})\\b").matcher(quality);
        if (matcher.find()) {
            return Integer.parseInt(matcher.group(1));
        }
        return null;
    }

    private BigDecimal parseCone(String quality, Integer totalEnds) {
        if (quality != null && !quality.isBlank()) {
            java.util.regex.Matcher coneMatcher = java.util.regex.Pattern.compile("(?i)cones?\\s*[:=-]?\\s*(\\d+(?:\\.\\d+)?)").matcher(quality);
            if (coneMatcher.find()) {
                try {
                    return new BigDecimal(coneMatcher.group(1));
                } catch (Exception ignored) {}
            }
        }
        return null;
    }

    // Get by Party ID
    public List<FabricOrder> getOrdersByPartyId(Long partyId) {
        return fabricOrderRepository.findByPartyPartyId(partyId);
    }

    // Get by Status
    public List<FabricOrder> getOrdersByStatus(String status) {
        return fabricOrderRepository.findByStatusIgnoreCase(status);
    }

    // Create Order
    public FabricOrder createOrder(FabricOrderDto request) {
        boolean openOrder = Boolean.TRUE.equals(request.getOpenOrder());
        if (request.getPartyId() == null && !openOrder) {
            throw new RuntimeException("Party ID is required for fabric order");
        }

        String orderNo = request.getOrderNo();
        if (openOrder) {
            orderNo = nextOpenOrderNo();
        }
        if (fabricOrderRepository.existsActiveByOrderNoIgnoreCase(orderNo)) {
            throw new RuntimeException("Fabric order already exists with order no: " + orderNo);
        }

        Parties party = request.getPartyId() == null ? null : partiesRepository.findById(request.getPartyId())
                .orElseThrow(() -> new RuntimeException("Party not found with id: " + request.getPartyId()));

        FabricOrder order = new FabricOrder();
        order.setOrderNo(orderNo);
        order.setOpenOrder(openOrder);
        order.setOrderDate(request.getOrderDate() != null ? request.getOrderDate() : LocalDate.now());
        order.setParty(party);
        order.setCount(findCount(request.getCountId()));
        order.setTickit(findTickit(request.getTickitId()));
        order.setSupplier(findParty(request.getSupplierId()));
        order.setQuality(request.getQuality());
        order.setLasa(request.getLasa());
        order.setRate(request.getRate());
        order.setOrderedMeters(request.getOrderedMeters());
        order.setDispatchedMeters(request.getDispatchedMeters() != null ? request.getDispatchedMeters() : BigDecimal.ZERO);
        order.setStatus(request.getStatus() != null ? request.getStatus() : "OPEN");
        order.setComplete(request.getComplete() != null ? request.getComplete() : false);

        return fabricOrderRepository.save(order);
    }

    // Update Order
    @Transactional
    public FabricOrder updateOrder(Long id, FabricOrderDto request) {
        FabricOrder order = getOrderById(id);

        String requestedOrderNo = request.getOrderNo();
        if (Boolean.TRUE.equals(order.getOpenOrder()) && request.getPartyId() != null) {
            if (requestedOrderNo == null || requestedOrderNo.isBlank()
                    || requestedOrderNo.equalsIgnoreCase(order.getOrderNo())) {
                throw new RuntimeException("Enter the customer's order number before assigning this open order");
            }
            order.setOriginalOpenOrderNo(order.getOrderNo());
        }

        if (fabricOrderRepository.findActiveByOrderNoIgnoreCase(requestedOrderNo)
                .filter(existing -> !existing.getOrderId().equals(id))
                .isPresent()) {
            throw new RuntimeException("Fabric order already exists with order no: " + request.getOrderNo());
        }

        if (request.getPartyId() != null) {
            Parties party = partiesRepository.findById(request.getPartyId())
                    .orElseThrow(() -> new RuntimeException("Party not found with id: " + request.getPartyId()));
            order.setParty(party);
        }

        order.setCount(findCount(request.getCountId()));
        order.setTickit(findTickit(request.getTickitId()));
        order.setSupplier(findParty(request.getSupplierId()));

        order.setOrderNo(requestedOrderNo);
        order.setOpenOrder(Boolean.TRUE.equals(request.getOpenOrder()) && request.getPartyId() == null);
        if (request.getOrderDate() != null) {
            order.setOrderDate(request.getOrderDate());
        }
        order.setQuality(request.getQuality());
        order.setLasa(request.getLasa());
        order.setRate(request.getRate());
        order.setOrderedMeters(request.getOrderedMeters());
        if (request.getDispatchedMeters() != null) {
            order.setDispatchedMeters(request.getDispatchedMeters());
        }
        if (request.getStatus() != null) {
            order.setStatus(request.getStatus());
        }
        if (request.getComplete() != null) {
            order.setComplete(request.getComplete());
        }

        FabricOrder savedOrder = fabricOrderRepository.save(order);
        synchronizeRelatedQuality(savedOrder.getOrderId(), savedOrder.getQuality());
        return savedOrder;
    }

    private String nextOpenOrderNo() {
        int highest = fabricOrderRepository.findAll().stream()
                .flatMap(order -> java.util.stream.Stream.of(order.getOrderNo(), order.getOriginalOpenOrderNo()))
                .filter(no -> no != null && no.matches("(?i)OP-\\d+"))
                .mapToInt(no -> Integer.parseInt(no.substring(3)))
                .max().orElse(0);
        return "OP-" + (highest + 1);
    }

    private void synchronizeRelatedQuality(Long orderId, String quality) {
        sizingSetRepository.findByOrderOrderId(orderId).forEach(set -> {
            set.setQuality(quality);
            sizingSetRepository.save(set);

            beamInwardRepository.findBySizingSetSizingSetId(set.getSizingSetId()).forEach(beam -> {
                beam.setQuality(quality);
                beamInwardRepository.save(beam);
            });
            weftDispatchRepository.findBySizingSetSizingSetId(set.getSizingSetId()).forEach(dispatch -> {
                dispatch.setQuality(quality);
                weftDispatchRepository.save(dispatch);
            });
            yarnOutDyeingRepository.findBySizingSetSizingSetId(set.getSizingSetId()).forEach(record -> {
                record.setQuality(quality);
                yarnOutDyeingRepository.save(record);
            });
        });

        beamInwardRepository.findByOrderOrderId(orderId).forEach(beam -> {
            beam.setQuality(quality);
            beamInwardRepository.save(beam);
        });
        yarnOutDyeingRepository.findByOrderOrderId(orderId).forEach(record -> {
            record.setQuality(quality);
            yarnOutDyeingRepository.save(record);
        });
    }

    private YarnCount findCount(Long id) {
        return id == null ? null : yarnCountRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Yarn count not found with id: " + id));
    }

    private Tickits findTickit(Long id) {
        // Tickit is optional on a fabric order. A stale selection should not block
        // creating/updating the order; persist it without the missing reference.
        return id == null ? null : tickitsRepository.findById(id).orElse(null);
    }

    private Parties findParty(Long id) {
        return id == null ? null : partiesRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Supplier party not found with id: " + id));
    }

    // Delete Order
    @Transactional
    public void deleteOrder(Long id) {
        FabricOrder order = getOrderById(id);

        sizingSetRepository.findByOrderOrderId(id).forEach(sizingSet -> {
            weftDispatchRepository.deleteAll(
                    weftDispatchRepository.findBySizingSetSizingSetId(sizingSet.getSizingSetId()));
            beamInwardRepository.deleteAll(
                    beamInwardRepository.findBySizingSetSizingSetId(sizingSet.getSizingSetId()));
                deleteYarnOutDyeingRecords(
                    yarnOutDyeingRepository.findBySizingSetSizingSetId(sizingSet.getSizingSetId()));
        });

        List<Long> sizingInwardIds = sizingYarnInwardRepository.findByOrderOrderId(id).stream()
            .map(sizingInward -> sizingInward.getSizingInwardId())
            .toList();
        List<Long> yarnInwardIds = yarnInwardRepository.findByOrderOrderId(id).stream()
            .map(yarnInward -> yarnInward.getYarnInwardId())
            .toList();
        deleteLinkedRewindingIssues(sizingInwardIds, yarnInwardIds);

        deleteLegacyOrderLinkedRecords(id);
        sizingSetRepository.deleteAll(sizingSetRepository.findByOrderOrderId(id));
        entityManager.flush();
        sizingYarnInwardRepository.deleteAll(sizingYarnInwardRepository.findByOrderOrderId(id));
        entityManager.flush();
        yarnInwardRepository.deleteAll(yarnInwardRepository.findByOrderOrderId(id));
        beamInwardRepository.deleteAll(beamInwardRepository.findByOrderOrderId(id));
        deleteYarnOutDyeingRecords(yarnOutDyeingRepository.findByOrderOrderId(id));

        order.setArchived(true);
        fabricOrderRepository.save(order);
    }

    private void deleteLegacyOrderLinkedRecords(Long orderId) {
        String[] tables = {
                "yarn_out_weft",
                "yarn_returns",
                "fabric_dispatch",
            "finish_fabric_inward",
            "fabric_process_out",
            "fabric_inward"
        };

        for (String table : tables) {
            entityManager.createNativeQuery("DELETE FROM " + table + " WHERE order_id = :orderId")
                    .setParameter("orderId", orderId)
                    .executeUpdate();
        }
    }

    private void deleteLinkedRewindingIssues(List<Long> sizingInwardIds, List<Long> yarnInwardIds) {
        List<RewindingIssue> linkedIssues = rewindingIssueRepository.findAll().stream()
                .filter(issue -> issue.getLines().stream().anyMatch(line ->
                        (line.getSizingInwardId() != null && sizingInwardIds.contains(line.getSizingInwardId()))
                                || (line.getYarnInwardId() != null && yarnInwardIds.contains(line.getYarnInwardId()))))
                .toList();

        linkedIssues.forEach(issue -> {
            rewindingYarnReceiveRepository.findByRewindingIssueGetpassNoIgnoreCase(issue.getGetpassNo())
                    .ifPresent(rewindingYarnReceiveRepository::delete);
            rewindingYarnReceiveRepository.flush();
            rewindingIssueRepository.delete(issue);
        });
        rewindingIssueRepository.flush();
    }

    private void deleteYarnOutDyeingRecords(List<YarnOutDyeing> records) {
        records.forEach(record -> {
            Long dyeingOutId = record.getDyeingOutId();
            yarnReceiveDyeingRepository.deleteAll(
                    yarnReceiveDyeingRepository.findByYarnOutDyeingDyeingOutId(dyeingOutId));
            entityManager.flush();
            entityManager.createNativeQuery(
                    "DELETE FROM dyed_yarn_inward WHERE dyeing_out_id = :dyeingOutId")
                    .setParameter("dyeingOutId", dyeingOutId)
                    .executeUpdate();
        });
        yarnOutDyeingRepository.deleteAll(records);
    }
}
