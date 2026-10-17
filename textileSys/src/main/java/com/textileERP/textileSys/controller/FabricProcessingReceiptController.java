package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.FabricProcessingReceiptDto;
import com.textileERP.textileSys.model.FabricProcessingReceipt;
import com.textileERP.textileSys.service.FabricProcessingReceiptService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/fabric-processing-receipts")
@CrossOrigin(origins = "*")
public class FabricProcessingReceiptController {

    private final FabricProcessingReceiptService service;

    public FabricProcessingReceiptController(FabricProcessingReceiptService service) {
        this.service = service;
    }

    @GetMapping
    public List<FabricProcessingReceipt> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<FabricProcessingReceipt> create(@RequestBody FabricProcessingReceiptDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public FabricProcessingReceipt update(
            @PathVariable Long id,
            @RequestBody FabricProcessingReceiptDto request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
