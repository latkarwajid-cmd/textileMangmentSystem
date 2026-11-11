-- Keep sizing set allocations linked to the sizing inward row that supplied them.
-- The guards also support databases where Hibernate already created the column
-- or where the foreign key was added manually.
SET @sizing_line_has_inward_column = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'sizing_set_yarn_lines'
      AND column_name = 'sizing_inward_id'
);

SET @sizing_line_add_inward_column = IF(
    @sizing_line_has_inward_column = 0,
    'ALTER TABLE sizing_set_yarn_lines ADD COLUMN sizing_inward_id BIGINT NULL',
    'SELECT 1'
);
PREPARE sizing_line_add_inward_column_stmt FROM @sizing_line_add_inward_column;
EXECUTE sizing_line_add_inward_column_stmt;
DEALLOCATE PREPARE sizing_line_add_inward_column_stmt;

SET @sizing_line_has_inward_fk = (
    SELECT COUNT(*)
    FROM information_schema.key_column_usage
    WHERE table_schema = DATABASE()
      AND table_name = 'sizing_set_yarn_lines'
      AND column_name = 'sizing_inward_id'
      AND referenced_table_name = 'sizing_yarn_inward'
      AND referenced_column_name = 'sizing_inward_id'
);

SET @sizing_line_add_inward_fk = IF(
    @sizing_line_has_inward_fk = 0,
    'ALTER TABLE sizing_set_yarn_lines ADD CONSTRAINT fk_sizing_line_sizing_inward FOREIGN KEY (sizing_inward_id) REFERENCES sizing_yarn_inward (sizing_inward_id)',
    'SELECT 1'
);
PREPARE sizing_line_add_inward_fk_stmt FROM @sizing_line_add_inward_fk;
EXECUTE sizing_line_add_inward_fk_stmt;
DEALLOCATE PREPARE sizing_line_add_inward_fk_stmt;
