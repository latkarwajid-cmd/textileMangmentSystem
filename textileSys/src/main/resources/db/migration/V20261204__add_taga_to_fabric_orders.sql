SET @fabric_orders_has_taga = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'fabric_orders'
      AND column_name = 'taga'
);

SET @fabric_orders_add_taga = IF(
    @fabric_orders_has_taga = 0,
    'ALTER TABLE fabric_orders ADD COLUMN taga DECIMAL(12, 3) NULL',
    'SELECT 1'
);
PREPARE fabric_orders_add_taga_stmt FROM @fabric_orders_add_taga;
EXECUTE fabric_orders_add_taga_stmt;
DEALLOCATE PREPARE fabric_orders_add_taga_stmt;
