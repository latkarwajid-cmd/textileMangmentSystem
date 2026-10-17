package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.FabricProcessingReceiptLine;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FabricProcessingReceiptLineRepository extends JpaRepository<FabricProcessingReceiptLine, Long> {
    boolean existsBySourceIssueLineId(Long sourceIssueLineId);

    boolean existsBySourceIssueLineIdIn(Collection<Long> sourceIssueLineIds);

    List<FabricProcessingReceiptLine> findAllBySourceIssueId(Long sourceIssueId);

    Optional<FabricProcessingReceiptLine> findBySourceIssueLineId(Long sourceIssueLineId);
}
