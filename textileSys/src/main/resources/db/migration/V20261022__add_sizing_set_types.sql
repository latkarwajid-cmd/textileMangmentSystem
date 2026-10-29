ALTER TABLE yarn_counts
    MODIFY COLUMN count_number DECIMAL(10, 3) NULL DEFAULT 0;

UPDATE yarn_counts
SET count_number = 0
WHERE count_number IS NULL;

ALTER TABLE yarn_counts
    MODIFY COLUMN count_number INT NOT NULL;

ALTER TABLE sizing_sets
    ADD COLUMN set_type VARCHAR(30) NOT NULL DEFAULT 'REGULAR_SET';
