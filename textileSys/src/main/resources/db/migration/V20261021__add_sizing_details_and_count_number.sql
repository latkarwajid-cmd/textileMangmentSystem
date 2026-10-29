ALTER TABLE yarn_counts
    ADD COLUMN count_number DECIMAL(10, 3);

UPDATE yarn_counts
SET count_number = CAST(
    NULLIF(
        REGEXP_SUBSTR(count_name, '[0-9]+([.][0-9]+)?'),
        ''
    ) AS DECIMAL(10, 3)
)
WHERE count_number IS NULL;

ALTER TABLE sizing_sets
    ADD COLUMN tara_part_details TEXT;
