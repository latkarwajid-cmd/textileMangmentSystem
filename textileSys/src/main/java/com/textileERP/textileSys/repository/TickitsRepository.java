package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.Tickits;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TickitsRepository extends JpaRepository<Tickits, Long> {

    // Get only active tickits
    List<Tickits> findByActiveTrue();

    List<Tickits> findByPartyPartyIdAndActiveTrue(Long partyId);

    // Check duplicate tickit name while creating
    boolean existsByTickitNameIgnoreCaseAndPartyPartyId(String tickitName, Long partyId);

    // Check duplicate tickit name while updating
    // Excludes the current tickit ID
    boolean existsByTickitNameIgnoreCaseAndPartyPartyIdAndTickitIdNot(
            String tickitName, Long partyId, Long tickitId);
}
