CREATE TABLE yarn_bookings (
    yarn_booking_id BIGINT NOT NULL AUTO_INCREMENT,
    booking_no VARCHAR(50) NOT NULL,
    booking_date DATE NOT NULL,
    supplier_id BIGINT NOT NULL,
    count_id BIGINT NULL,
    tickit_id BIGINT NULL,
    bags DECIMAL(12, 3) NOT NULL,
    cone_per_bag DECIMAL(12, 3) NULL,
    total_cones DECIMAL(12, 3) NULL,
    weight_per_bag DECIMAL(12, 3) NOT NULL,
    weight_kg DECIMAL(12, 3) NOT NULL,
    rate DECIMAL(12, 2) NOT NULL,
    gst_percent DECIMAL(5, 2) NOT NULL DEFAULT 0,
    estimated_amount DECIMAL(14, 2) NOT NULL,
    expected_delivery_date DATE NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'BOOKED',
    remarks TEXT NULL,
    PRIMARY KEY (yarn_booking_id),
    CONSTRAINT uk_yarn_bookings_booking_no UNIQUE (booking_no),
    CONSTRAINT fk_yarn_bookings_supplier FOREIGN KEY (supplier_id) REFERENCES parties (party_id),
    CONSTRAINT fk_yarn_bookings_count FOREIGN KEY (count_id) REFERENCES yarn_counts (count_id),
    CONSTRAINT fk_yarn_bookings_tickit FOREIGN KEY (tickit_id) REFERENCES tickits (tickit_id),
    INDEX idx_yarn_bookings_supplier_date (supplier_id, booking_date),
    INDEX idx_yarn_bookings_status_delivery (status, expected_delivery_date)
);

ALTER TABLE yarn_inward
    ADD COLUMN yarn_booking_id BIGINT NULL,
    ADD INDEX idx_yarn_inward_booking (yarn_booking_id),
    ADD CONSTRAINT fk_yarn_inward_booking FOREIGN KEY (yarn_booking_id)
        REFERENCES yarn_bookings (yarn_booking_id);
