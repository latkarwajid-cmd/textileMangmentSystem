ALTER TABLE fabric_inward_taga_row
    ADD COLUMN issued_for_processing BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE fabric_processing_issue
    ADD COLUMN order_no VARCHAR(100) NULL;

ALTER TABLE fabric_processing_issue_line
    ADD COLUMN source_taga_row_id BIGINT NULL,
    ADD COLUMN sr_no INT NULL,
    ADD COLUMN taga_no VARCHAR(100) NULL,
    ADD COLUMN l_no VARCHAR(100) NULL,
    ADD COLUMN gram DECIMAL(14, 3) NULL;
