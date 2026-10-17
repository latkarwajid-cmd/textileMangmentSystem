package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_processing_receipt")
public class FabricProcessingReceipt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_processing_receipt_id")
    private Long fabricProcessingReceiptId;

    @Column(name = "process_name", nullable = false, length = 200)
    private String processName;

    @Column(name = "receipt_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate receiptDate;

    @Column(name = "challan_no", length = 100)
    private String challanNo;

    @Column(name = "received_meter_total", precision = 14, scale = 3)
    private BigDecimal receivedMeter;

    @OneToMany(mappedBy = "receipt", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference("fabric-processing-receipt-lines")
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<FabricProcessingReceiptLine> lines = new ArrayList<>();
}
