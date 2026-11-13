package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.YarnBookingDto;
import com.textileERP.textileSys.model.YarnBooking;
import com.textileERP.textileSys.service.YarnBookingService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/yarn-bookings")
@CrossOrigin(origins = "*")
public class YarnBookingController {

    private final YarnBookingService service;

    public YarnBookingController(YarnBookingService service) {
        this.service = service;
    }

    @GetMapping
    public List<YarnBooking> getAll() {
        return service.getAll();
    }

    @GetMapping("/{id}")
    public YarnBooking getById(@PathVariable Long id) {
        return service.getById(id);
    }

    @PostMapping
    public ResponseEntity<YarnBooking> create(@RequestBody YarnBookingDto request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @PutMapping("/{id}")
    public YarnBooking update(@PathVariable Long id, @RequestBody YarnBookingDto request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
