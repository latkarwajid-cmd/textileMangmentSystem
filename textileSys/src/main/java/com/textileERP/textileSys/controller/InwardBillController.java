package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.InwardBillDto;
import com.textileERP.textileSys.model.InwardBill;
import com.textileERP.textileSys.service.InwardBillService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/inward-bills")
@CrossOrigin(origins = "*")
public class InwardBillController {

    private final InwardBillService service;

    public InwardBillController(InwardBillService service) {
        this.service = service;
    }

    @GetMapping
    public List<InwardBill> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<InwardBill> create(@RequestBody InwardBillDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }

    @PutMapping("/{id}")
    public ResponseEntity<InwardBill> update(@PathVariable Long id, @RequestBody InwardBillDto request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
