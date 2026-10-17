package com.textileERP.textileSys.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Data
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "fabric_processing_issue")
public class FabricProcessingIssue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "fabric_processing_issue_id")
    private Long fabricProcessingIssueId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "sizing_set_id", nullable = false)
    private SizingSet sizingSet;

    @Column(name = "set_no", nullable = false, length = 100)
    private String setNo;

    @Column(name = "order_no", length = 100)
    private String orderNo;

    @Column(name = "process_name", length = 200)
    private String processName;

    @Column(name = "processing_challan_no", length = 100)
    private String processingChallanNo;

    @Column(name = "issue_date", nullable = false)
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private LocalDate issueDate;

    @Column(name = "deleted", nullable = false)
    private Boolean deleted = false;

    @OneToMany(mappedBy = "issue", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference("fabric-processing-lines")
    private List<FabricProcessingIssueLine> lines = new ArrayList<>();
}
