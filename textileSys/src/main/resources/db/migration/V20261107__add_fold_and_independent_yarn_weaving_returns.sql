ALTER TABLE fabric_inward_from_weaver
    ADD COLUMN fold DECIMAL(14, 3) NULL;

CREATE TABLE yarn_weaving_return (
    yarn_weaving_return_id BIGINT NOT NULL AUTO_INCREMENT,
    beam_inward_id BIGINT NOT NULL,
    weaver_name VARCHAR(200) NOT NULL,
    yarn_count VARCHAR(50) NOT NULL,
    return_date DATE NOT NULL,
    weight_kg DECIMAL(14, 3) NOT NULL,
    remark TEXT NULL,
    PRIMARY KEY (yarn_weaving_return_id),
    CONSTRAINT fk_yarn_weaving_return_beam
        FOREIGN KEY (beam_inward_id) REFERENCES beam_inward (beam_inward_id)
);

CREATE INDEX idx_yarn_weaving_return_beam_inward_id
    ON yarn_weaving_return (beam_inward_id);
