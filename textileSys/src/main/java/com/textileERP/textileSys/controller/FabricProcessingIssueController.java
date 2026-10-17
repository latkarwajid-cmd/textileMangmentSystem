package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.FabricProcessingIssueDto;
import com.textileERP.textileSys.model.FabricProcessingIssue;
import com.textileERP.textileSys.service.FabricProcessingIssueService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/fabric-processing-issues")
@CrossOrigin(origins = "*")
public class FabricProcessingIssueController {

    private final FabricProcessingIssueService service;

    public FabricProcessingIssueController(FabricProcessingIssueService service) {
        this.service = service;
    }

    @GetMapping
    public List<FabricProcessingIssue> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<FabricProcessingIssue> create(@RequestBody FabricProcessingIssueDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public ResponseEntity<FabricProcessingIssue> update(
            @PathVariable Long id,
            @RequestBody FabricProcessingIssueDto request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
