ALTER TABLE fabric_orders
    MODIFY COLUMN party_id BIGINT NULL,
    ADD COLUMN open_order BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN original_open_order_no VARCHAR(50) NULL;
