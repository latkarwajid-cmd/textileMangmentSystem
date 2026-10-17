ALTER TABLE weft_dispatch
    ADD COLUMN beam_allocated_meters DECIMAL(14, 3);

ALTER TABLE fabric_inward_from_weaver
    ADD COLUMN weft_dispatch_id BIGINT;
