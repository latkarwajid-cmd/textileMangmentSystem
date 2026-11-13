CREATE TABLE yarn_reconciliation_report (
    yarn_reconciliation_report_id BIGINT NOT NULL AUTO_INCREMENT,
    report_no VARCHAR(100) NOT NULL,
    sizing_set_id BIGINT NOT NULL,
    set_no VARCHAR(100) NOT NULL,
    weaver_name VARCHAR(200) NOT NULL,
    opening_yarn_kg DECIMAL(16, 3) NOT NULL,
    inward_yarn_kg DECIMAL(16, 3) NOT NULL,
    used_yarn_kg DECIMAL(16, 3) NOT NULL,
    remaining_yarn_kg DECIMAL(16, 3) NOT NULL,
    report_data_json LONGTEXT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    PRIMARY KEY (yarn_reconciliation_report_id),
    CONSTRAINT fk_yarn_reconciliation_report_sizing_set
        FOREIGN KEY (sizing_set_id) REFERENCES sizing_sets (sizing_set_id),
    CONSTRAINT uk_yarn_reconciliation_report_no UNIQUE (report_no),
    INDEX idx_yarn_reconciliation_report_set_created (sizing_set_id, created_at)
);
