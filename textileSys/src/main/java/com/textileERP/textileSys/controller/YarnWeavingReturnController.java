package com.textileERP.textileSys.controller;

import com.textileERP.textileSys.dto.YarnWeavingReturnDto;
import com.textileERP.textileSys.model.YarnWeavingReturn;
import com.textileERP.textileSys.service.YarnWeavingReturnService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/yarn-weaving-returns")
@CrossOrigin(origins = "*")
public class YarnWeavingReturnController {

    private final YarnWeavingReturnService service;

    public YarnWeavingReturnController(YarnWeavingReturnService service) {
        this.service = service;
    }

    @GetMapping
    public List<YarnWeavingReturn> getAll() {
        return service.getAll();
    }

    @PostMapping
    public ResponseEntity<YarnWeavingReturn> create(@RequestBody YarnWeavingReturnDto request) {
        return new ResponseEntity<>(service.create(request), HttpStatus.CREATED);
    }
}
