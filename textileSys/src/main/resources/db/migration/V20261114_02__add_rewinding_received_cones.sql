ALTER TABLE rewinding_yarn_receive_line
    ADD COLUMN no_of_cones DECIMAL(12, 3) NOT NULL DEFAULT 0 AFTER packages_count;
