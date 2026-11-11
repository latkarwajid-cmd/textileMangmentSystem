ALTER TABLE weft_dispatch
    ADD COLUMN pick DECIMAL(14, 3) NULL,
    ADD COLUMN reed_space DECIMAL(14, 3) NULL,
    ADD COLUMN crimp DECIMAL(14, 3) NULL,
    ADD COLUMN weft_requirements TEXT NULL;
