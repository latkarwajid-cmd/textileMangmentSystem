ALTER TABLE fabric_orders
    ADD COLUMN source_open_order_id BIGINT NULL,
    ADD INDEX idx_fabric_orders_source_open_order (source_open_order_id),
    ADD CONSTRAINT fk_fabric_orders_source_open_order
        FOREIGN KEY (source_open_order_id) REFERENCES fabric_orders (order_id);
