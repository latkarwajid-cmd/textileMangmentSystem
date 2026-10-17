package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.FabricInwardFromWeaverDto;
import com.textileERP.textileSys.model.FabricInwardFromWeaver;
import com.textileERP.textileSys.service.FabricInwardFromWeaverService;
import com.textileERP.textileSys.service.GeminiTagaExtractionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/fabric-inward-from-weavers")
@CrossOrigin(origins = "*")
public class FabricInwardFromWeaverController {

    private final FabricInwardFromWeaverService service;
    private final GeminiTagaExtractionService geminiTagaExtractionService;

    public FabricInwardFromWeaverController(FabricInwardFromWeaverService service, GeminiTagaExtractionService geminiTagaExtractionService) {
        this.service = service;
        this.geminiTagaExtractionService = geminiTagaExtractionService;
    }

    @GetMapping
    public List<FabricInwardFromWeaver> getAll() {
        return service.getAll();
    }

    @PostMapping("/extract-taga")
    public ResponseEntity<?> extractTaga(@RequestPart("file") MultipartFile file) {
        try {
            return ResponseEntity.ok(geminiTagaExtractionService.extract(file));
        } catch (GeminiTagaExtractionService.GeminiUnavailableException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping
    public ResponseEntity<FabricInwardFromWeaver> create(@RequestBody FabricInwardFromWeaverDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public ResponseEntity<FabricInwardFromWeaver> update(
            @PathVariable Long id,
            @RequestBody FabricInwardFromWeaverDto request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
