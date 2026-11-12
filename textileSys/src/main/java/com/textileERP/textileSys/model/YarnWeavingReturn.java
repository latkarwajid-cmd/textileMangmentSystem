package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "yarn_weaving_return")
public class YarnWeavingReturn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "yarn_weaving_return_id")
    private Long yarnWeavingReturnId;

    @Column(name = "beam_inward_id", nullable = false)
    private Long beamInwardId;

    @Column(name = "weaver_name", nullable = false, length = 200)
    private String weaverName;

    @Column(name = "yarn_count", nullable = false, length = 50)
    private String yarnCount;

    @Column(name = "return_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate returnDate;

    @Column(name = "weight_kg", nullable = false, precision = 14, scale = 3)
    private BigDecimal weightKg;

    @Column(name = "remark", columnDefinition = "TEXT")
    private String remark;
}
