ALTER TABLE fabric_inward_from_weaver
    ADD COLUMN beam_inward_id BIGINT;

CREATE INDEX idx_fabric_inward_beam_inward_id
    ON fabric_inward_from_weaver (beam_inward_id);
