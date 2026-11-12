package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.InwardBill;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InwardBillRepository extends JpaRepository<InwardBill, Long> {
    List<InwardBill> findAllByOrderByInwardBillIdDesc();
}
