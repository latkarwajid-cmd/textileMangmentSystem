package com.textileERP.textileSys.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.textileERP.textileSys.dto.YarnReconciliationReportDto;
import com.textileERP.textileSys.service.YarnReconciliationReportService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/yarn-reconciliation-reports")
@CrossOrigin(origins = "*")
public class YarnReconciliationReportController {

    private final YarnReconciliationReportService service;

    public YarnReconciliationReportController(YarnReconciliationReportService service) {
        this.service = service;
    }

    @GetMapping
    public List<JsonNode> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<JsonNode> create(@RequestBody YarnReconciliationReportDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public ResponseEntity<JsonNode> update(
            @PathVariable Long id,
            @RequestBody YarnReconciliationReportDto request) {
        return ResponseEntity.ok(service.update(id, request));
    }
}
