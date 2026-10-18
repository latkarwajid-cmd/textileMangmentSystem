CREATE TABLE fabric_customer_dispatch (
    fabric_dispatch_id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    dispatch_date DATE NOT NULL,
    challan_no VARCHAR(100),
    invoice_no VARCHAR(100),
    vehicle_no VARCHAR(100),
    transport_party_name VARCHAR(200),
    total_meters DECIMAL(14, 3) NOT NULL,
    total_weight DECIMAL(14, 3) NOT NULL,
    PRIMARY KEY (fabric_dispatch_id),
    CONSTRAINT fk_fabric_customer_dispatch_order FOREIGN KEY (order_id) REFERENCES fabric_orders (order_id)
);

CREATE TABLE fabric_customer_dispatch_line (
    fabric_dispatch_line_id BIGINT NOT NULL AUTO_INCREMENT,
    fabric_dispatch_id BIGINT NOT NULL,
    source_type VARCHAR(30) NOT NULL,
    source_id BIGINT NOT NULL,
    taga_no VARCHAR(100),
    meter DECIMAL(14, 3) NOT NULL,
    weight DECIMAL(14, 3),
    shade VARCHAR(100),
    warehouse_location VARCHAR(200),
    PRIMARY KEY (fabric_dispatch_line_id),
    CONSTRAINT uk_fabric_customer_dispatch_source_roll UNIQUE (source_type, source_id),
    CONSTRAINT fk_fabric_customer_dispatch_line_dispatch FOREIGN KEY (fabric_dispatch_id)
        REFERENCES fabric_customer_dispatch (fabric_dispatch_id)
);
