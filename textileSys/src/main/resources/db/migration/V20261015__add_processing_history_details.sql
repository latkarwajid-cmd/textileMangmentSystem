ALTER TABLE fabric_processing_issue
    ADD COLUMN process_name VARCHAR(200) NULL,
    ADD COLUMN deleted BOOLEAN NOT NULL DEFAULT FALSE;
