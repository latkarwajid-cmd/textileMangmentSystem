ALTER TABLE inward_bill
    ADD COLUMN broker_name VARCHAR(200) NULL,
    ADD COLUMN credit_days INT NULL,
    ADD COLUMN due_date DATE NULL,
    ADD COLUMN transport_details_json TEXT NULL,
    ADD COLUMN gst_rate DECIMAL(5,2) NULL,
    ADD COLUMN add_amount DECIMAL(14,2) NULL,
    ADD COLUMN less_amount DECIMAL(14,2) NULL,
    ADD COLUMN round_off DECIMAL(14,2) NULL;
