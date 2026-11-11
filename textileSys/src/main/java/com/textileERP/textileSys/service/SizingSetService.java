package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.SizingSetDto;
import com.textileERP.textileSys.dto.SizingSetYarnLineDto;
import com.textileERP.textileSys.model.FabricOrder;
import com.textileERP.textileSys.model.Parties;
import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.model.SizingSetYarnLine;
import com.textileERP.textileSys.model.SizingUnit;
import com.textileERP.textileSys.model.SizingYarnInward;
import com.textileERP.textileSys.model.Tickits;
import com.textileERP.textileSys.model.YarnCount;
import com.textileERP.textileSys.model.YarnInward;
import com.textileERP.textileSys.repository.FabricOrderRepository;
import com.textileERP.textileSys.repository.PartiesRepository;
import com.textileERP.textileSys.repository.SizingSetRepository;
import com.textileERP.textileSys.repository.SizingUnitRepository;
import com.textileERP.textileSys.repository.SizingYarnInwardRepository;
import com.textileERP.textileSys.repository.TickitsRepository;
import com.textileERP.textileSys.repository.YarnCountRepository;
import com.textileERP.textileSys.repository.YarnInwardRepository;

import jakarta.transaction.Transactional;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class SizingSetService {

    private static final Set<String> SOURCES = Set.of(
            "Gate Pass",
            "Yarn In",
            "Warehouse",
            "Sizing",
            "Dyeing",
            "Other"
    );

    private static final Set<String> CONDITIONS = Set.of(
            "Fresh",
            "Winding",
            "Used"
    );

    private final SizingSetRepository sizingSetRepository;
    private final FabricOrderRepository fabricOrderRepository;
    private final PartiesRepository partiesRepository;
    private final SizingUnitRepository sizingUnitRepository;
    private final TickitsRepository tickitsRepository;
    private final YarnCountRepository yarnCountRepository;
    private final YarnInwardRepository yarnInwardRepository;
    private final SizingYarnInwardRepository sizingYarnInwardRepository;

    public SizingSetService(
            SizingSetRepository sizingSetRepository,
            FabricOrderRepository fabricOrderRepository,
            PartiesRepository partiesRepository,
            SizingUnitRepository sizingUnitRepository,
            TickitsRepository tickitsRepository,
            YarnCountRepository yarnCountRepository,
            YarnInwardRepository yarnInwardRepository,
            SizingYarnInwardRepository sizingYarnInwardRepository
    ) {
        this.sizingSetRepository = sizingSetRepository;
        this.fabricOrderRepository = fabricOrderRepository;
        this.partiesRepository = partiesRepository;
        this.sizingUnitRepository = sizingUnitRepository;
        this.tickitsRepository = tickitsRepository;
        this.yarnCountRepository = yarnCountRepository;
        this.yarnInwardRepository = yarnInwardRepository;
        this.sizingYarnInwardRepository = sizingYarnInwardRepository;
    }

    // ============================================================
    // GET ALL
    // ============================================================

    public List<SizingSet> getAllSizingSets() {
        return sizingSetRepository.findAll();
    }

    public List<SizingSet> getSizingSetReport(
            Long firmId,
            String fromSet,
            String toSet,
            LocalDate fromDate,
            LocalDate toDate) {
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new IllegalArgumentException("fromDate cannot be later than toDate");
        }

        String normalizedFromSet = normalizeSetNo(fromSet);
        String normalizedToSet = normalizeSetNo(toSet);
        if (normalizedFromSet != null && normalizedToSet != null
                && compareSetNumbers(normalizedFromSet, normalizedToSet) > 0) {
            throw new IllegalArgumentException("fromSet cannot be later than toSet");
        }

        return sizingSetRepository.findAll().stream()
                .filter(set -> set.getStatus() == null || !"DELETED".equalsIgnoreCase(set.getStatus()))
                .filter(set -> firmId == null
                        || (set.getOrder() != null
                        && set.getOrder().getSupplier() != null
                        && firmId.equals(set.getOrder().getSupplier().getPartyId())))
                .filter(set -> fromDate == null || (set.getSetDate() != null && !set.getSetDate().isBefore(fromDate)))
                .filter(set -> toDate == null || (set.getSetDate() != null && !set.getSetDate().isAfter(toDate)))
                .filter(set -> normalizedFromSet == null || compareSetNumbers(normalizeSetNo(set.getSetNo()), normalizedFromSet) >= 0)
                .filter(set -> normalizedToSet == null || compareSetNumbers(normalizeSetNo(set.getSetNo()), normalizedToSet) <= 0)
                .sorted((first, second) -> compareSetNumbers(normalizeSetNo(first.getSetNo()), normalizeSetNo(second.getSetNo())))
                .toList();
    }

    private String normalizeSetNo(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim().toUpperCase();
    }

    private int compareSetNumbers(String first, String second) {
        if (first == null) return second == null ? 0 : -1;
        if (second == null) return 1;
        java.util.regex.Matcher firstMatch = java.util.regex.Pattern.compile("^(.*?)(\\d+)$").matcher(first);
        java.util.regex.Matcher secondMatch = java.util.regex.Pattern.compile("^(.*?)(\\d+)$").matcher(second);
        if (firstMatch.matches() && secondMatch.matches()) {
            int numberCompare = Integer.compare(
                    Integer.parseInt(firstMatch.group(2)),
                    Integer.parseInt(secondMatch.group(2))
            );
            if (numberCompare != 0) {
                return numberCompare;
            }
            return firstMatch.group(1).compareToIgnoreCase(secondMatch.group(1));
        }
        return first.compareToIgnoreCase(second);
    }

    // ============================================================
    // GET BY ID
    // ============================================================

    public SizingSet getSizingSetById(Long id) {

        return sizingSetRepository.findById(id)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Sizing set not found with id: " + id
                        )
                );
    }

    // ============================================================
    // INWARD LOOKUP
    // ============================================================

    public java.util.Map<String, Object> getInwardLookup(Long id) {
        SizingSet set = getSizingSetById(id);
        java.util.Map<String, Object> map = new java.util.HashMap<>();

        map.put("sizingSetId", set.getSizingSetId());
        map.put("setNo", set.getSetNo());

        // Party / Client
        Parties party = set.getParty();
        if (party == null && set.getOrder() != null) {
            party = set.getOrder().getParty();
        }
        map.put("partyId", party != null ? party.getPartyId() : null);
        map.put("partyName", party != null ? party.getPartyName() : "");
        map.put("clientName", party != null ? party.getPartyName() : "");

        // Order
        FabricOrder order = set.getOrder();
        map.put("orderId", order != null ? order.getOrderId() : null);
        map.put("orderNo", order != null ? order.getOrderNo() : "");

        // Quality
        String quality = set.getQuality();
        if ((quality == null || quality.isBlank()) && order != null) {
            quality = order.getQuality();
        }
        map.put("quality", quality != null ? quality : "");

        // Count & Ticket Resolution
        YarnCount count = set.getCount();
        Tickits tickit = set.getTickit();

        // 1. Check allocated yarn lines (direct, or via yarnInward / sizingInward)
        if (set.getYarnLines() != null && !set.getYarnLines().isEmpty()) {
            for (SizingSetYarnLine line : set.getYarnLines()) {
                if (count == null) {
                    if (line.getCount() != null) {
                        count = line.getCount();
                    } else if (line.getYarnInward() != null && line.getYarnInward().getCount() != null) {
                        count = line.getYarnInward().getCount();
                    } else if (line.getSizingInward() != null && line.getSizingInward().getCount() != null) {
                        count = line.getSizingInward().getCount();
                    }
                }
                if (tickit == null) {
                    if (line.getTickit() != null) {
                        tickit = line.getTickit();
                    } else if (line.getYarnInward() != null && line.getYarnInward().getTickit() != null) {
                        tickit = line.getYarnInward().getTickit();
                    } else if (line.getSizingInward() != null && line.getSizingInward().getTickit() != null) {
                        tickit = line.getSizingInward().getTickit();
                    }
                }
            }
        }

        // 2. Check linked fabric order if still null
        if (count == null && order != null) {
            count = order.getCount();
        }
        if (tickit == null && order != null) {
            tickit = order.getTickit();
        }

        String countName = count != null ? count.getCountName() : "";
        String tickitName = tickit != null ? tickit.getTickitName() : "";
        
        String countAndTicket = "";
        if (!countName.isBlank() && !tickitName.isBlank()) {
            countAndTicket = countName + " " + tickitName;
        } else if (!countName.isBlank()) {
            countAndTicket = countName;
        } else if (!tickitName.isBlank()) {
            countAndTicket = tickitName;
        } else if (set.getSizingCount() != null && !set.getSizingCount().isBlank()) {
            countAndTicket = set.getSizingCount();
        }

        // 3. If still empty, check quality string for count/ticket matches
        if (countAndTicket.isBlank() && quality != null) {
            for (YarnCount yc : yarnCountRepository.findAll()) {
                if (yc.getCountName() != null && quality.toLowerCase().contains(yc.getCountName().toLowerCase())) {
                    count = yc;
                    countName = yc.getCountName();
                    break;
                }
            }
            for (Tickits t : tickitsRepository.findAll()) {
                if (t.getTickitName() != null && quality.toLowerCase().contains(t.getTickitName().toLowerCase())) {
                    tickit = t;
                    tickitName = t.getTickitName();
                    break;
                }
            }
            if (!countName.isBlank() && !tickitName.isBlank()) {
                countAndTicket = countName + " " + tickitName;
            } else if (!countName.isBlank()) {
                countAndTicket = countName;
            } else if (!tickitName.isBlank()) {
                countAndTicket = tickitName;
            }
        }

        map.put("countId", count != null ? count.getCountId() : null);
        map.put("countName", countName);
        map.put("tickitId", tickit != null ? tickit.getTickitId() : null);
        map.put("tickitName", tickitName);
        map.put("countAndTicket", countAndTicket.trim());



        // Total ends
        map.put("totalEnds", set.getTotalEnds());

        // Sizing Unit
        SizingUnit sizingUnit = set.getSizingUnit();
        map.put("sizingId", sizingUnit != null ? sizingUnit.getSizingId() : null);
        map.put("sizingName", sizingUnit != null ? sizingUnit.getSizingName() : "");

        // Sizing meters
        map.put("sizingMeters", set.getSizingMeters() != null ? set.getSizingMeters() : set.getSizingMtr());
        map.put("partNo", set.getPartNo() != null ? set.getPartNo() : "");
        map.put("lasa", set.getLasa() != null ? set.getLasa() : "");
        map.put("taraPartDetails", set.getTaraPartDetails());
        map.put("setType", normalizeSetType(set.getSetType()));
        map.put("multipleTypeDetails", set.getMultipleTypeDetails());

        // Raw Yarn Issued Metrics for Pink Slip Reconciliation
        BigDecimal issuedBags = set.getBags();
        BigDecimal issuedCones = set.getCone();
        BigDecimal issuedWeight = set.getWeightKg();

        if (set.getYarnLines() != null && !set.getYarnLines().isEmpty()) {
            BigDecimal sumBags = BigDecimal.ZERO;
            BigDecimal sumCones = BigDecimal.ZERO;
            BigDecimal sumWeight = BigDecimal.ZERO;
            for (SizingSetYarnLine line : set.getYarnLines()) {
                if (line.getBags() != null) sumBags = sumBags.add(line.getBags());
                if (line.getCones() != null) sumCones = sumCones.add(line.getCones());
                if (line.getWeightKg() != null) sumWeight = sumWeight.add(line.getWeightKg());
            }
            if (issuedBags == null || issuedBags.compareTo(BigDecimal.ZERO) == 0) issuedBags = sumBags;
            if (issuedCones == null || issuedCones.compareTo(BigDecimal.ZERO) == 0) issuedCones = sumCones;
            if (issuedWeight == null || issuedWeight.compareTo(BigDecimal.ZERO) == 0) issuedWeight = sumWeight;
        }

        map.put("issuedBags", issuedBags != null ? issuedBags : BigDecimal.ZERO);
        map.put("issuedCones", issuedCones != null ? issuedCones : BigDecimal.ZERO);
        map.put("issuedWeightKg", issuedWeight != null ? issuedWeight : BigDecimal.ZERO);

        Map<Long, Map<String, Object>> issuedByCount = new LinkedHashMap<>();
        if (set.getYarnLines() != null) {
            for (SizingSetYarnLine line : set.getYarnLines()) {
                YarnCount lineCount = line.getCount();
                if (lineCount == null && line.getYarnInward() != null) {
                    lineCount = line.getYarnInward().getCount();
                }
                if (lineCount == null && line.getSizingInward() != null) {
                    lineCount = line.getSizingInward().getCount();
                }
                if (lineCount == null || lineCount.getCountId() == null) continue;
                YarnCount issuedCount = lineCount;

                Map<String, Object> countEntry = issuedByCount.computeIfAbsent(issuedCount.getCountId(), countKey -> {
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("countId", countKey);
                    entry.put("countName", issuedCount.getCountName());
                    entry.put("bags", BigDecimal.ZERO);
                    entry.put("weightKg", BigDecimal.ZERO);
                    return entry;
                });
                BigDecimal lineBags = line.getBags() != null ? line.getBags() : BigDecimal.ZERO;
                BigDecimal lineWeight = line.getWeightKg() != null ? line.getWeightKg() : BigDecimal.ZERO;
                countEntry.put("bags", ((BigDecimal) countEntry.get("bags")).add(lineBags));
                countEntry.put("weightKg", ((BigDecimal) countEntry.get("weightKg")).add(lineWeight));
            }
        }
        map.put("issuedYarnByCount", new ArrayList<>(issuedByCount.values()));


        return map;
    }

    // ============================================================
    // GENERATE NEXT SET NUMBER
    // ============================================================
    public String generateNextSetNo() {

        List<SizingSet> sets = sizingSetRepository.findAll();

        int maxNumber = 0;

        Pattern pattern =
                Pattern.compile("SET-(\\d+)", Pattern.CASE_INSENSITIVE);

        for (SizingSet set : sets) {
            if ("DELETED".equalsIgnoreCase(set.getStatus())) {
                continue;
            }

            if (set.getSetNo() == null) {
                continue;
            }

            Matcher matcher = pattern.matcher(set.getSetNo().trim());

            if (matcher.find()) {
                try {
                    int number = Integer.parseInt(matcher.group(1));

                    if (number > maxNumber) {
                        maxNumber = number;
                    }
                } catch (NumberFormatException ignored) {
                    // Ignore invalid set numbers.
                }
            }
        }

        // Pad to 2 digits: single-digit gets one leading zero (SET-01), 10+ have none.
        return String.format("SET-%02d", maxNumber + 1);
    }

    // ============================================================
    // CREATE
    // ============================================================

    @Transactional
    public SizingSet createSizingSet(
            SizingSetDto request
    ) {

        if (request == null) {
            throw new RuntimeException(
                    "Sizing set request cannot be null"
            );
        }

        String setNo =
                request.getSetNo() == null
                        ? null
                        : request.getSetNo().trim();

        validateSetNo(setNo);

        if (sizingSetRepository
                .existsActiveSetNoIgnoreCase(setNo)) {

            throw new RuntimeException(
                    "Sizing set already exists with set no: "
                            + setNo
            );
        }

        SizingSet sizingSet =
                new SizingSet();

        applyHeader(
                sizingSet,
                request
        );

        /*
         * IMPORTANT:
         * yarnLines is already initialized in the entity.
         *
         * replaceYarnLines() adds to that same collection.
         */
        replaceYarnLines(
                sizingSet,
                request.getYarnLines()
        );

        return sizingSetRepository.save(
                sizingSet
        );
    }

    // ============================================================
    // UPDATE
    // ============================================================

    @Transactional
    public SizingSet updateSizingSet(
            Long id,
            SizingSetDto request
    ) {

        if (request == null) {
            throw new RuntimeException(
                    "Sizing set request cannot be null"
            );
        }

        SizingSet existing =
                getSizingSetById(id);

        String setNo =
                request.getSetNo() == null
                        ? null
                        : request.getSetNo().trim();

        validateSetNo(setNo);

        if (sizingSetRepository
                .existsActiveSetNoIgnoreCaseExcludingId(setNo, id)) {

            throw new RuntimeException(
                    "Sizing set already exists with set no: "
                            + setNo
            );
        }

        /*
         * ========================================================
         * STEP 1
         * Restore stock used by old allocations.
         * ========================================================
         */
        restoreAllocatedStock(existing);

        /*
         * ========================================================
         * STEP 2
         *
         * VERY IMPORTANT:
         *
         * DO NOT DO:
         *
         * existing.setYarnLines(new ArrayList<>());
         *
         * because orphanRemoval=true.
         *
         * Keep Hibernate's managed collection and clear it.
         * ========================================================
         */
        if (existing.getYarnLines() != null) {
            existing.getYarnLines().clear();
        }

        /*
         * ========================================================
         * STEP 3
         * Update header.
         * ========================================================
         */
        applyHeader(
                existing,
                request
        );

        /*
         * ========================================================
         * STEP 4
         * Add new lines to the SAME managed collection.
         * ========================================================
         */
        replaceYarnLines(
                existing,
                request.getYarnLines()
        );

        /*
         * Hibernate will save the entity and handle
         * orphanRemoval correctly.
         */
        return sizingSetRepository.save(
                existing
        );
    }

    // ============================================================
    // SOFT DELETE
    // ============================================================

    @Transactional
    public void softDeleteSizingSet(Long id) {

        SizingSet existing =
                getSizingSetById(id);

        /*
         * Return previously allocated stock.
         */
        restoreAllocatedStock(existing);

        /*
         * Keep Hibernate's managed collection.
         */
        if (existing.getYarnLines() != null) {
            existing.getYarnLines().clear();
        }

        existing.setStatus("DELETED");

        sizingSetRepository.save(
                existing
        );
    }

    // ============================================================
    // APPLY HEADER
    // ============================================================

    private String normalizeSetType(String setType) {
        if ("SPLIT_SET".equals(setType)) return "SPLIT_SET";
        if ("MULTIPLE_TYPE".equals(setType)) return "MULTIPLE_TYPE";
        return "REGULAR_SET";
    }

    private void applyHeader(
            SizingSet sizingSet,
            SizingSetDto request
    ) {

        sizingSet.setSetNo(
                request.getSetNo() == null
                        ? null
                        : request.getSetNo().trim()
        );

        /*
         * Set date
         */
        if (request.getSetDate() != null) {
            sizingSet.setSetDate(
                    request.getSetDate()
            );
        } else if (sizingSet.getSetDate() == null) {
            sizingSet.setSetDate(
                    LocalDate.now()
            );
        }

        sizingSet.setPartNo(
                request.getPartNo()
        );

        sizingSet.setLasa(
                request.getLasa()
        );

        /*
         * ========================================================
         * ORDER
         * ========================================================
         */

        FabricOrder order = null;

        if (request.getOrderId() != null) {

            order =
                    fabricOrderRepository
                            .findById(
                                    request.getOrderId()
                            )
                            .orElseThrow(() ->
                                    new RuntimeException(
                                            "Fabric order not found with id: "
                                                    + request.getOrderId()
                                    )
                            );
        }

        sizingSet.setOrder(order);


        /*
         * ========================================================
         * PARTY
         * ========================================================
         */

        Parties party = null;

        if (request.getPartyId() != null) {

            party =
                    partiesRepository
                            .findById(
                                    request.getPartyId()
                            )
                            .orElseThrow(() ->
                                    new RuntimeException(
                                            "Party not found with id: "
                                                    + request.getPartyId()
                                    )
                            );
        }

        /*
         * If party wasn't explicitly sent,
         * derive it from order.
         */
        if (party == null && order != null) {
            party = order.getParty();
        }

        sizingSet.setParty(party);


        /*
         * ========================================================
         * SIZING UNIT
         * ========================================================
         */

        final Long sizingId = request.getSizingId() != null
                ? request.getSizingId()
                : request.getSizingPartyId() == null
                        ? null
                        : sizingUnitRepository
                                .findFirstByPartyPartyIdAndActiveTrue(request.getSizingPartyId())
                                .map(SizingUnit::getSizingId)
                                .orElseGet(() -> createOrReactivateSizingUnit(request.getSizingPartyId()).getSizingId());

        if (sizingId != null) {

            SizingUnit sizingUnit =
                    sizingUnitRepository
                            .findById(
                                    sizingId
                            )
                            .orElseThrow(() ->
                                    new RuntimeException(
                                            "Sizing unit not found with id: "
                                                    + sizingId
                                    )
                            );

            sizingSet.setSizingUnit(
                    sizingUnit
            );

        } else {

            sizingSet.setSizingUnit(
                    null
            );
        }


        /*
         * ========================================================
         * COUNT
         *
         * Header count/tickit are optional.
         *
         * This avoids failing the entire Sizing Set because
         * frontend sent an invalid/stale count ID.
         * ========================================================
         */

        if (request.getCountId() != null) {

            sizingSet.setCount(
                    findCount(
                            request.getCountId()
                    )
            );

        } else {

            sizingSet.setCount(
                    null
            );
        }


        /*
         * ========================================================
         * TICKIT
         * ========================================================
         */

        if (request.getTickitId() != null) {

            sizingSet.setTickit(
                    findTickit(
                            request.getTickitId()
                    )
            );

        } else {

            sizingSet.setTickit(
                    null
            );
        }


        /*
         * ========================================================
         * QUALITY
         * ========================================================
         */

        String quality =
                request.getQuality();

        if (quality == null
                && order != null) {

            quality =
                    order.getQuality();
        }

        sizingSet.setQuality(
                quality
        );


        /*
         * ========================================================
         * TOTAL ENDS
         * ========================================================
         */

        Integer totalEnds =
                request.getTotalEnds();

        if (totalEnds == null
                && quality != null) {

            totalEnds =
                    parseTotalEnds(
                            quality
                    );
        }

        sizingSet.setTotalEnds(
                totalEnds
        );


        /*
         * ========================================================
         * SIZING METERS
         * ========================================================
         */

        sizingSet.setSizingMeters(
                request.getSizingMeters()
        );


        /*
         * ========================================================
         * OUT DATE
         * ========================================================
         */

        sizingSet.setOutDate(
                request.getOutDate()
        );


        /*
         * ========================================================
         * FINANCIAL / QUANTITY FIELDS
         * ========================================================
         */

        sizingSet.setBags(
                request.getBags()
        );

        sizingSet.setCone(
                request.getCone()
        );

        sizingSet.setWeightKg(
                request.getWeightKg()
        );

        sizingSet.setRate(
                request.getRate()
        );

        sizingSet.setBillNo(
                request.getBillNo()
        );

        sizingSet.setAmount(
                request.getAmount()
        );

        sizingSet.setTotalEnd(
                request.getTotalEnd()
        );

        sizingSet.setSizingMtr(
                request.getSizingMtr()
        );

        sizingSet.setTaraPartDetails(
                request.getTaraPartDetails()
        );

        sizingSet.setSetType(normalizeSetType(request.getSetType()));
        sizingSet.setMultipleTypeDetails(
                "MULTIPLE_TYPE".equals(normalizeSetType(request.getSetType()))
                        ? request.getMultipleTypeDetails()
                        : null
        );

        sizingSet.setSizingReceivedKhart(
                request.getSizingReceivedKhart()
        );

        sizingSet.setSizingFreshYarnReceived(
                request.getSizingFreshYarnReceived()
        );

        sizingSet.setBalanceInSizing(
                request.getBalanceInSizing()
        );

        sizingSet.setSizingConsumption(
                request.getSizingConsumption()
        );

        sizingSet.setSizingCount(
                request.getSizingCount()
        );


        /*
         * ========================================================
         * STATUS
         * ========================================================
         */

        if (request.getStatus() != null
                && !request.getStatus().isBlank()) {

            sizingSet.setStatus(
                    request.getStatus()
            );

        } else if (sizingSet.getStatus() == null) {

            sizingSet.setStatus(
                    "OPEN"
            );
        }
    }

    private SizingUnit createOrReactivateSizingUnit(Long partyId) {
        Parties sizingParty = partiesRepository.findById(partyId)
                .orElseThrow(() -> new RuntimeException("Sizing party not found with id: " + partyId));

        SizingUnit sizingUnit = sizingUnitRepository.findFirstByPartyPartyId(partyId)
                .orElseGet(() -> {
                    SizingUnit unit = new SizingUnit();
                    unit.setSizingName(sizingParty.getPartyName());
                    unit.setParty(sizingParty);
                    return unit;
                });
        sizingUnit.setActive(true);
        return sizingUnitRepository.save(sizingUnit);
    }

    // ============================================================
    // REPLACE YARN LINES
    // ============================================================

    private void replaceYarnLines(
            SizingSet sizingSet,
            List<SizingSetYarnLineDto> lineDtos
    ) {

        /*
         * Make sure collection exists.
         *
         * Normally it is already initialized in SizingSet.
         */
        if (sizingSet.getYarnLines() == null) {

            sizingSet.setYarnLines(
                    new ArrayList<>()
            );
        }

        /*
         * IMPORTANT:
         *
         * We clear the existing collection instead of replacing it.
         *
         * This is safe for Hibernate orphanRemoval.
         */
        sizingSet.getYarnLines().clear();

        if (lineDtos == null
                || lineDtos.isEmpty()) {

            return;
        }

        int index = 1;

        BigDecimal totalBags =
                BigDecimal.ZERO;

        BigDecimal totalWeight =
                BigDecimal.ZERO;

        BigDecimal totalCones =
                BigDecimal.ZERO;


        for (SizingSetYarnLineDto dto
                : lineDtos) {

            if (dto == null) {
                continue;
            }


            /*
             * ====================================================
             * CREATE NEW LINE
             * ====================================================
             */

            SizingSetYarnLine line =
                    new SizingSetYarnLine();

            /*
             * VERY IMPORTANT
             *
             * Set owning side.
             */
            line.setSizingSet(
                    sizingSet
            );


            /*
             * ====================================================
             * SR NO
             * ====================================================
             */

            line.setSrNo(
                    dto.getSrNo() != null
                            ? dto.getSrNo()
                            : index
            );


            /*
             * ====================================================
             * SOURCE
             * ====================================================
             */

            String source =
                    normalizeSource(
                            dto.getSourceFrom()
                    );

            line.setSourceFrom(
                    source
            );


            /*
             * ====================================================
             * FRESH / WINDING
             * ====================================================
             */

            line.setFreshWinding(
                    normalizeCondition(
                            dto.getFreshWinding()
                    )
            );


            /*
             * ====================================================
             * BAGS
             * ====================================================
             */

            BigDecimal bags =
                    requirePositive(
                            dto.getBags(),
                            "Bags",
                            index
                    );


            /*
             * ====================================================
             * CONES
             * ====================================================
             */

            BigDecimal cones =
                    requireNonNegative(
                            dto.getCones(),
                            "Cones",
                            index
                    );


            /*
             * ====================================================
             * WEIGHT
             * ====================================================
             */

            BigDecimal weight =
                    requireNonNegative(
                            dto.getWeightKg(),
                            "Weight",
                            index
                    );

            BigDecimal weightPerBag =
                    dto.getWeightPerBag() == null
                            ? null
                            : requireNonNegative(dto.getWeightPerBag(), "Weight per bag", index);


            line.setBags(
                    bags
            );

            line.setCones(
                    cones
            );

            // If client provided weightPerBag prefer weightPerBag * bags as authoritative
            if (weightPerBag != null) {
                line.setWeightPerBag(weightPerBag);
                BigDecimal computed = weightPerBag.multiply(bags).setScale(3, RoundingMode.HALF_UP);
                line.setWeightKg(computed);
                weight = computed;
            } else {
                line.setWeightKg(weight);
            }

            line.setRemark(
                    dto.getRemark()
            );


            /*
             * ====================================================
             * YARN INWARD
             * ====================================================
             */

            if (dto.getYarnInwardId() != null) {

                YarnInward inward =
                        yarnInwardRepository
                                .findById(
                                        dto.getYarnInwardId()
                                )
                                .orElseThrow(() ->
                                        new RuntimeException(
                                                "Yarn Inward not found with id: "
                                                        + dto.getYarnInwardId()
                                        )
                                );


                line.setYarnInward(
                        inward
                );


                /*
                 * Use Count from Yarn Inward if frontend
                 * didn't provide one.
                 */
                if (dto.getCountId() != null) {

                    line.setCount(
                            findCount(
                                    dto.getCountId()
                            )
                    );

                } else {

                    line.setCount(
                            inward.getCount()
                    );
                }


                /*
                 * Use Tickit from Yarn Inward if frontend
                 * didn't provide one.
                 */
                if (dto.getTickitId() != null) {

                    line.setTickit(
                            findTickit(
                                    dto.getTickitId()
                            )
                    );

                } else {

                    line.setTickit(
                            inward.getTickit()
                    );
                }


                /*
                 * Deduct newly allocated stock.
                 */
                deductYarnInwardStock(
                        inward,
                        bags,
                        cones,
                        weight,
                        index
                );
            }


            /*
             * ====================================================
             * SIZING INWARD
             * ====================================================
             */

            if (dto.getSizingInwardId() != null) {

                SizingYarnInward sizingInward =
                        sizingYarnInwardRepository
                                .findById(
                                        dto.getSizingInwardId()
                                )
                                .orElseThrow(() ->
                                        new RuntimeException(
                                                "Sizing Inward not found with id: "
                                                        + dto.getSizingInwardId()
                                        )
                                );


                line.setSizingInward(
                        sizingInward
                );


                /*
                 * Use Count from Sizing Inward.
                 */
                if (dto.getCountId() != null) {

                    line.setCount(
                            findCount(
                                    dto.getCountId()
                            )
                    );

                } else {

                    line.setCount(
                            sizingInward.getCount()
                    );
                }


                /*
                 * Use Tickit from Sizing Inward.
                 */
                if (dto.getTickitId() != null) {

                    line.setTickit(
                            findTickit(
                                    dto.getTickitId()
                            )
                    );

                } else {

                    line.setTickit(
                            sizingInward.getTickit()
                    );
                }


                /*
                 * Deduct newly allocated sizing stock.
                 */
                deductSizingInwardStock(
                        sizingInward,
                        bags,
                        cones,
                        index
                );
            }


            /*
             * ====================================================
             * VALIDATE SOURCE
             * ====================================================
             */

            if (line.getYarnInward() == null
                    && line.getSizingInward() == null) {

                throw new RuntimeException(
                        "Yarn Inward or Sizing Inward is required "
                                + "for line " + index
                );
            }


            /*
             * A single line cannot use both.
             */
            if (line.getYarnInward() != null
                    && line.getSizingInward() != null) {

                throw new RuntimeException(
                        "A yarn line cannot use both "
                                + "Yarn Inward and Sizing Inward. "
                                + "Line: " + index
                );
            }


            /*
             * ====================================================
             * ADD TO HIBERNATE MANAGED COLLECTION
             * ====================================================
             */

            sizingSet.getYarnLines().add(
                    line
            );


            /*
             * ====================================================
             * TOTALS
             * ====================================================
             */

            totalBags =
                    totalBags.add(
                            bags
                    );

            totalCones =
                    totalCones.add(
                            cones
                    );

            totalWeight =
                    totalWeight.add(
                            weight
                    );


            index++;
        }


        /*
         * ========================================================
         * AUTO UPDATE HEADER TOTALS
         * ========================================================
         */

        sizingSet.setBags(
                totalBags
        );

        sizingSet.setCone(
                totalCones
        );

        sizingSet.setWeightKg(
                totalWeight
        );
    }

    // ============================================================
    // RESTORE OLD ALLOCATED STOCK
    // ============================================================

    private void restoreAllocatedStock(
            SizingSet sizingSet
    ) {

        if (sizingSet.getYarnLines() == null) {
            return;
        }


        for (
                SizingSetYarnLine line
                : sizingSet.getYarnLines()
        ) {

            if (line == null) {
                continue;
            }


            BigDecimal bags =
                    line.getBags();


            if (bags == null
                    || bags.compareTo(
                    BigDecimal.ZERO
            ) <= 0) {

                continue;
            }


            /*
             * ====================================================
             * RESTORE YARN INWARD
             * ====================================================
             */

            if (line.getYarnInward() != null) {

                YarnInward inward =
                        line.getYarnInward();

                BigDecimal currentBags =
                        inward.getBags() == null
                                ? BigDecimal.ZERO
                                : inward.getBags();

                BigDecimal currentCone =
                        inward.getYCone() == null
                                ? BigDecimal.ZERO
                                : inward.getYCone();

                BigDecimal currentWeight =
                        inward.getWeightKg() == null
                                ? BigDecimal.ZERO
                                : inward.getWeightKg();

                BigDecimal lineCones =
                        line.getCones() == null
                                ? BigDecimal.ZERO
                                : line.getCones();

                BigDecimal lineWeight =
                        line.getWeightKg() == null
                                ? BigDecimal.ZERO
                                : line.getWeightKg();

                inward.setBags(
                        currentBags.add(bags)
                );

                inward.setYCone(
                        currentCone.add(lineCones)
                                .setScale(3, RoundingMode.HALF_UP)
                );

                inward.setWeightKg(
                        currentWeight.add(lineWeight)
                                .setScale(3, RoundingMode.HALF_UP)
                );

                /*
                 * If all allocated bags and cones have been restored,
                 * make the Yarn Inward FRESH again and restore the
                 * original stock values.
                 */
                boolean bagsFullyRestored =
                        inward.getOriginalBags() != null
                                && inward.getBags() != null
                                && inward.getBags().compareTo(
                                inward.getOriginalBags()
                        ) >= 0;

                boolean conesFullyRestored =
                        inward.getOriginalYCone() != null
                                && inward.getYCone() != null
                                && inward.getYCone().compareTo(
                                inward.getOriginalYCone()
                        ) >= 0;

                if (bagsFullyRestored && conesFullyRestored) {

                    inward.setBags(
                            inward.getOriginalBags()
                    );

                    inward.setYCone(
                            inward.getOriginalYCone()
                    );

                    if (inward.getOriginalWeightKg() != null) {
                        inward.setWeightKg(
                                inward.getOriginalWeightKg()
                        );
                    }

                    inward.setType("FRESH");

                } else {

                    inward.setType("REMAINING");
                }

                yarnInwardRepository.save(inward);
            }

            /*
             * ====================================================
             * RESTORE SIZING INWARD
             * ====================================================
             */

            if (line.getSizingInward() != null) {

                SizingYarnInward inward =
                        line.getSizingInward();

                BigDecimal current =
                        inward.getBags() == null
                                ? BigDecimal.ZERO
                                : inward.getBags();

                inward.setBags(
                        current.add(
                                bags
                        )
                );

                BigDecimal currentCones = sizingInwardAvailableCones(inward);
                if (currentCones != null) {
                    inward.setConesReturned(currentCones.add(
                            line.getCones() == null ? BigDecimal.ZERO : line.getCones()
                    ).setScale(3, RoundingMode.HALF_UP));
                }

                sizingYarnInwardRepository.save(
                        inward
                );
            }
        }
    }

    // ============================================================
    // DEDUCT YARN INWARD STOCK
    // ============================================================

    private void deductYarnInwardStock(
            YarnInward inward,
            BigDecimal bags,
            BigDecimal cones,
            BigDecimal issuedWeight,
            int lineNo
    ) {

        BigDecimal availableBags =
                inward.getBags() == null
                        ? BigDecimal.ZERO
                        : inward.getBags();

        BigDecimal availableCone =
                inward.getYCone() == null
                        ? BigDecimal.ZERO
                        : inward.getYCone();

        BigDecimal issuedCones =
                cones == null
                        ? BigDecimal.ZERO
                        : cones;

        BigDecimal weight =
                issuedWeight == null
                        ? BigDecimal.ZERO
                        : issuedWeight;

        if (bags.compareTo(availableBags) > 0) {
            throw new RuntimeException(
                    "Insufficient Yarn In stock for line "
                            + lineNo
                            + ". Available bags: "
                            + availableBags
                            + ", Requested: "
                            + bags
            );
        }

        if (issuedCones.compareTo(availableCone) > 0) {
            throw new RuntimeException(
                    "Insufficient Yarn In cone stock for line "
                            + lineNo
                            + ". Available cones: "
                            + availableCone
                            + ", Requested: "
                            + issuedCones
            );
        }

        /*
         * Store original values once.
         */
        if (inward.getOriginalBags() == null) {
            inward.setOriginalBags(availableBags);
        }

        if (inward.getOriginalYCone() == null) {
            inward.setOriginalYCone(availableCone);
        }

        if (inward.getOriginalWeightKg() == null) {
            inward.setOriginalWeightKg(
                    inward.getWeightKg() == null
                            ? BigDecimal.ZERO
                            : inward.getWeightKg()
            );
        }

        BigDecimal remainingBags =
                availableBags.subtract(bags);

        BigDecimal remainingCone =
                availableCone.subtract(issuedCones);

        BigDecimal currentWeight =
                inward.getWeightKg() == null
                        ? BigDecimal.ZERO
                        : inward.getWeightKg();

        BigDecimal remainingWeight =
                currentWeight.subtract(weight);

        if (remainingWeight.compareTo(BigDecimal.ZERO) < 0) {
            remainingWeight = BigDecimal.ZERO;
        }

        inward.setBags(
                remainingBags.setScale(3, RoundingMode.HALF_UP)
        );

        inward.setYCone(
                remainingCone.setScale(3, RoundingMode.HALF_UP)
        );

        inward.setWeightKg(
                remainingWeight.setScale(3, RoundingMode.HALF_UP)
        );

        /*
         * Any issued quantity means the remaining stock is partial.
         */
        if (bags.compareTo(BigDecimal.ZERO) > 0
                || issuedCones.compareTo(BigDecimal.ZERO) > 0) {
            inward.setType("REMAINING");
        }

        yarnInwardRepository.save(inward);
    }

    // ============================================================
    // DEDUCT SIZING INWARD STOCK
    // ============================================================

    private void deductSizingInwardStock(
            SizingYarnInward inward,
            BigDecimal bags,
            BigDecimal cones,
            int lineNo
    ) {

        BigDecimal available =
                inward.getBags() == null
                        ? BigDecimal.ZERO
                        : inward.getBags();


        if (bags.compareTo(
                available
        ) > 0) {

            throw new RuntimeException(
                    "Insufficient Sizing In stock for line "
                            + lineNo
                            + ". Available: "
                            + available
                            + ", Requested: "
                            + bags
            );
        }


        inward.setBags(
                available.subtract(
                        bags
                )
        );

        BigDecimal availableCones = sizingInwardAvailableCones(inward);
        if (availableCones != null) {
            BigDecimal issuedCones = cones == null ? BigDecimal.ZERO : cones;
            if (issuedCones.compareTo(availableCones) > 0) {
                throw new RuntimeException(
                        "Insufficient Sizing In cone stock for line " + lineNo
                                + ". Available: " + availableCones + ", Requested: " + issuedCones
                );
            }
            inward.setConesReturned(availableCones.subtract(issuedCones)
                    .setScale(3, RoundingMode.HALF_UP));
        }

        sizingYarnInwardRepository.save(
                inward
        );
    }

    private BigDecimal sizingInwardAvailableCones(SizingYarnInward inward) {
        if (inward.getConesReturned() != null) return inward.getConesReturned();
        if (inward.getRemark() == null) return null;
        Matcher matcher = Pattern.compile("Cones Returned:\\s*([\\d.]+)", Pattern.CASE_INSENSITIVE)
                .matcher(inward.getRemark());
        return matcher.find() ? new BigDecimal(matcher.group(1)) : null;
    }

    // ============================================================
    // FIND COUNT
    // ============================================================

    private YarnCount findCount(
            Long id
    ) {

        if (id == null) {
            return null;
        }

        return yarnCountRepository
                .findById(id)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Yarn count not found with id: "
                                        + id
                        )
                );
    }

    // ============================================================
    // FIND TICKIT
    // ============================================================

    private Tickits findTickit(
            Long id
    ) {

        if (id == null) {
            return null;
        }

        return tickitsRepository
                .findById(id)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Tickit not found with id: "
                                        + id
                        )
                );
    }

    // ============================================================
    // VALIDATE SET NUMBER
    // ============================================================

    private void validateSetNo(
            String setNo
    ) {

        if (setNo == null
                || setNo.isBlank()) {

            throw new RuntimeException(
                    "Set number is required"
            );
        }
    }

    // ============================================================
    // NORMALIZE SOURCE
    // ============================================================

    private String normalizeSource(
            String source
    ) {

        if (source == null
                || source.isBlank()) {

            return "Yarn In";
        }

        String value =
                source.trim();


        for (String allowed
                : SOURCES) {

            if (allowed.equalsIgnoreCase(
                    value
            )) {

                return allowed;
            }
        }


        /*
         * Support frontend variations.
         */
        if (value.equalsIgnoreCase("YARN_IN")) {
            return "Yarn In";
        }

        if (value.equalsIgnoreCase("SIZING_IN")) {
            return "Sizing";
        }

        if (value.equalsIgnoreCase("GATE_PASS")) {
            return "Gate Pass";
        }

        if (value.equalsIgnoreCase("WAREHOUSE")) {
            return "Warehouse";
        }

        if (value.equalsIgnoreCase("DYEING")) {
            return "Dyeing";
        }

        if (value.equalsIgnoreCase("OTHER")) {
            return "Other";
        }


        throw new RuntimeException(
                "Invalid source: "
                        + source
                        + ". Allowed values: "
                        + SOURCES
        );
    }

    // ============================================================
    // NORMALIZE CONDITION
    // ============================================================

    private String normalizeCondition(
            String condition
    ) {

        if (condition == null
                || condition.isBlank()) {

            return "Fresh";
        }

        String value =
                condition.trim();


        for (String allowed
                : CONDITIONS) {

            if (allowed.equalsIgnoreCase(
                    value
            )) {

                return allowed;
            }
        }


        throw new RuntimeException(
                "Invalid Fresh/Used/Winding value: "
                        + condition
        );
    }

    // ============================================================
    // REQUIRE NON NEGATIVE
    // ============================================================

    private BigDecimal requireNonNegative(
            BigDecimal value,
            String field,
            int lineNo
    ) {

        if (value == null) {
            return BigDecimal.ZERO;
        }

        if (value.compareTo(
                BigDecimal.ZERO
        ) < 0) {

            throw new RuntimeException(
                    field
                            + " cannot be negative "
                            + "for line "
                            + lineNo
            );
        }

        return value;
    }

    // ============================================================
    // REQUIRE POSITIVE
    // ============================================================

    private BigDecimal requirePositive(
            BigDecimal value,
            String field,
            int lineNo
    ) {

        if (value == null) {

            throw new RuntimeException(
                    field
                            + " is required for line "
                            + lineNo
            );
        }

        if (value.compareTo(
                BigDecimal.ZERO
        ) <= 0) {

            throw new RuntimeException(
                    field
                            + " must be greater than zero "
                            + "for line "
                            + lineNo
            );
        }

        return value;
    }

    // ============================================================
    // PARSE TOTAL ENDS
    // ============================================================

    private Integer parseTotalEnds(
            String quality
    ) {

        if (quality == null
                || quality.isBlank()) {

            return null;
        }


        /*
         * First try explicit "ends".
         *
         * Example:
         * 3400 Ends
         */
        Pattern endsPattern =
                Pattern.compile(
                        "(\\d+)\\s*ends",
                        Pattern.CASE_INSENSITIVE
                );

        Matcher endsMatcher =
                endsPattern.matcher(
                        quality
                );


        if (endsMatcher.find()) {

            try {

                return Integer.parseInt(
                        endsMatcher.group(1)
                );

            } catch (NumberFormatException ignored) {
                // Continue below
            }
        }


        /*
         * Fallback:
         * find a reasonably large number.
         */
        Pattern numberPattern =
                Pattern.compile(
                        "\\b(\\d{4,})\\b"
                );

        Matcher numberMatcher =
                numberPattern.matcher(
                        quality
                );


        if (numberMatcher.find()) {

            try {

                return Integer.parseInt(
                        numberMatcher.group(1)
                );

            } catch (NumberFormatException ignored) {
                // Return null below
            }
        }


        return null;
    }
}
