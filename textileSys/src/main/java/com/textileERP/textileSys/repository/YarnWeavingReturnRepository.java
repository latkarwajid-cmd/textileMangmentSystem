package com.textileERP.textileSys.repository;

import com.textileERP.textileSys.model.YarnWeavingReturn;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface YarnWeavingReturnRepository extends JpaRepository<YarnWeavingReturn, Long> {
    List<YarnWeavingReturn> findAllByOrderByYarnWeavingReturnIdDesc();
}
