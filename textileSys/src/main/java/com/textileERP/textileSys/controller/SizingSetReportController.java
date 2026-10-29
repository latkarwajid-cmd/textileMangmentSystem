package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.model.SizingSet;
import com.textileERP.textileSys.service.SizingSetService;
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
@RequestMapping("/api/reports/sizing-set")
@CrossOrigin(origins = "*")
public class SizingSetReportController {

    private final SizingSetService sizingSetService;

    public SizingSetReportController(SizingSetService sizingSetService) {
        this.sizingSetService = sizingSetService;
    }

    @GetMapping
    public ResponseEntity<List<SizingSet>> getReport(
            @RequestParam(required = false) Long firmId,
            @RequestParam(required = false) String fromSet,
            @RequestParam(required = false) String toSet,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate) {
        return ResponseEntity.ok(sizingSetService.getSizingSetReport(firmId, fromSet, toSet, fromDate, toDate));
    }
}
