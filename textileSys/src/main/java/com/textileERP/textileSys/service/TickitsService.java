package com.textileERP.textileSys.service;

import com.textileERP.textileSys.dto.TickitsDto;
import com.textileERP.textileSys.model.Tickits;
import com.textileERP.textileSys.model.Parties;
import com.textileERP.textileSys.repository.PartiesRepository;
import com.textileERP.textileSys.repository.TickitsRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class TickitsService {

    private final TickitsRepository tickitsRepository;
    private final PartiesRepository partiesRepository;

    public TickitsService(TickitsRepository tickitsRepository, PartiesRepository partiesRepository) {
        this.tickitsRepository = tickitsRepository;
        this.partiesRepository = partiesRepository;
    }

    // =========================================================
    // GET ALL ACTIVE TICKITS
    // =========================================================

    public List<Tickits> getAllTickits() {
        return tickitsRepository.findByActiveTrue();
    }

    public List<Tickits> getTickitsByPartyId(Long partyId) {
        return tickitsRepository.findByPartyPartyIdAndActiveTrue(partyId);
    }

    // =========================================================
    // GET TICKIT BY ID
    // =========================================================

    public Tickits getTickitById(Long id) {

        return tickitsRepository.findById(id)
                .orElseThrow(() ->
                        new RuntimeException(
                                "Tickit not found with id: " + id
                        )
                );
    }

    // =========================================================
    // CREATE TICKIT
    // =========================================================

    public Tickits createTickit(TickitsDto request) {

        if (request.getTickitName() == null ||
                request.getTickitName().trim().isEmpty()) {

            throw new RuntimeException(
                    "Tickit name is required"
            );
        }

        String tickitName =
                request.getTickitName().trim();

        Parties party = getParty(request.getPartyId());

        if (tickitsRepository.existsByTickitNameIgnoreCaseAndPartyPartyId(tickitName, party.getPartyId())) {

            throw new RuntimeException(
                    "Tickit with this name already exists"
            );
        }

        Tickits tickit = new Tickits();

        tickit.setTickitName(tickitName);
        tickit.setParty(party);

        tickit.setActive(true);

        return tickitsRepository.save(tickit);
    }

    // =========================================================
    // UPDATE TICKIT
    // =========================================================

    public Tickits updateTickit(
            Long id,
            TickitsDto request
    ) {

        Tickits tickit =
                getTickitById(id);

        if (request.getTickitName() == null ||
                request.getTickitName().trim().isEmpty()) {

            throw new RuntimeException(
                    "Tickit name is required"
            );
        }

        String tickitName =
                request.getTickitName().trim();
        Parties party = getParty(request.getPartyId());

        // Check duplicate name,
        // but ignore the current tickit
        if (tickitsRepository
                .existsByTickitNameIgnoreCaseAndPartyPartyIdAndTickitIdNot(
                        tickitName,
                        party.getPartyId(),
                        id
                )) {

            throw new RuntimeException(
                    "Tickit with this name already exists"
            );
        }

        tickit.setTickitName(
                tickitName
        );
        tickit.setParty(party);

        return tickitsRepository.save(tickit);
    }

    private Parties getParty(Long partyId) {
        if (partyId == null) {
            throw new IllegalArgumentException("Party is required for a tickit");
        }
        return partiesRepository.findById(partyId)
                .orElseThrow(() -> new IllegalArgumentException("Party not found with id: " + partyId));
    }

    // =========================================================
    // SOFT DELETE
    // =========================================================

    public void deleteTickit(Long id) {

        Tickits tickit =
                getTickitById(id);

        tickit.setActive(false);

        tickitsRepository.save(tickit);
    }
}
