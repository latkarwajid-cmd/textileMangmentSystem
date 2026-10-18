package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.FabricDispatchDto;
import com.textileERP.textileSys.model.FabricDispatch;
import com.textileERP.textileSys.service.FabricDispatchService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/fabric-dispatches")
@CrossOrigin(origins = "*")
public class FabricDispatchController {
    private final FabricDispatchService service;

    public FabricDispatchController(FabricDispatchService service) {
        this.service = service;
    }

    @GetMapping("/stock")
    public List<Map<String, Object>> getAvailableStock(@RequestParam Long orderId,
                                                        @RequestParam(defaultValue = "WEAVER") String source) {
        return service.getAvailableStock(orderId, source);
    }

    @GetMapping
    public List<FabricDispatch> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<FabricDispatch> create(@RequestBody FabricDispatchDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }
}
