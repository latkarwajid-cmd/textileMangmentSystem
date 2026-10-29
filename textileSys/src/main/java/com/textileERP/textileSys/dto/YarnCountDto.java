package com.textileERP.textileSys.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class YarnCountDto {
    private String countName;
    private Integer countNumber;
    private String countType;
    private String description;
}
