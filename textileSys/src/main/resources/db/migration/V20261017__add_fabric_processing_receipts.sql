CREATE TABLE fabric_processing_receipt (
    fabric_processing_receipt_id BIGINT NOT NULL AUTO_INCREMENT,
    process_name VARCHAR(200) NOT NULL,
    receipt_date DATE NOT NULL,
    challan_no VARCHAR(100) NULL,
    PRIMARY KEY (fabric_processing_receipt_id)
);

CREATE TABLE fabric_processing_receipt_line (
    fabric_processing_receipt_line_id BIGINT NOT NULL AUTO_INCREMENT,
    fabric_processing_receipt_id BIGINT NOT NULL,
    source_issue_id BIGINT NOT NULL,
    source_issue_line_id BIGINT NOT NULL,
    source_challan_no VARCHAR(100) NULL,
    order_no VARCHAR(100) NULL,
    set_no VARCHAR(100) NULL,
    sr_no INT NULL,
    taga_no VARCHAR(100) NULL,
    l_no VARCHAR(100) NULL,
    sent_meter DECIMAL(14, 3) NULL,
    received_meter DECIMAL(14, 3) NOT NULL,
    PRIMARY KEY (fabric_processing_receipt_line_id),
    CONSTRAINT uk_processing_receipt_source_issue_line UNIQUE (source_issue_line_id),
    CONSTRAINT fk_processing_receipt_line_receipt
        FOREIGN KEY (fabric_processing_receipt_id)
        REFERENCES fabric_processing_receipt (fabric_processing_receipt_id)
);
