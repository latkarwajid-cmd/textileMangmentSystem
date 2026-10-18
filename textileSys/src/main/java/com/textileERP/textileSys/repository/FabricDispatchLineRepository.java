package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.FabricDispatchLine;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FabricDispatchLineRepository extends JpaRepository<FabricDispatchLine, Long> {
    boolean existsBySourceTypeAndSourceId(String sourceType, Long sourceId);
}
