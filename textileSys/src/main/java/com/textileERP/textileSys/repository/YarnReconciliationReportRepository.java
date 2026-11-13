package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.YarnReconciliationReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface YarnReconciliationReportRepository extends JpaRepository<YarnReconciliationReport, Long> {
    List<YarnReconciliationReport> findAllByOrderByCreatedAtDesc();

    List<YarnReconciliationReport> findBySizingSetIdOrderByCreatedAtDesc(Long sizingSetId);
}
