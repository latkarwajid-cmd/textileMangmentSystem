package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.model.YarnInward;
import com.textileERP.textileSys.service.YarnInwardService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reports/yarn-inward")
@CrossOrigin(origins = "*")
public class YarnInwardReportController {

    private final YarnInwardService yarnInwardService;

    public YarnInwardReportController(YarnInwardService yarnInwardService) {
        this.yarnInwardService = yarnInwardService;
    }

    @GetMapping
    public ResponseEntity<List<YarnInward>> getReport(
            @RequestParam(required = false) Long firmId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) Long partyId,
            @RequestParam(name = "count", required = false) Long countId) {
        return ResponseEntity.ok(yarnInwardService.getYarnInwardReport(firmId, fromDate, toDate, partyId, countId));
    }
}
