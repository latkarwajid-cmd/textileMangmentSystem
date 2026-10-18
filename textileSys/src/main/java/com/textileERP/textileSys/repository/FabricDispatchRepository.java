package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.FabricDispatch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FabricDispatchRepository extends JpaRepository<FabricDispatch, Long> {
    List<FabricDispatch> findByOrderOrderIdOrderByDispatchDateDescFabricDispatchIdDesc(Long orderId);
}
