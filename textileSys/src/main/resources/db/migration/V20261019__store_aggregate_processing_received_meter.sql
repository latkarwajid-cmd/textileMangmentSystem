ALTER TABLE fabric_processing_receipt
    ADD COLUMN received_meter_total DECIMAL(14, 3) NULL;

UPDATE fabric_processing_receipt receipt
SET received_meter_total = (
    SELECT SUM(line.received_meter)
    FROM fabric_processing_receipt_line line
    WHERE line.fabric_processing_receipt_id = receipt.fabric_processing_receipt_id
);

ALTER TABLE fabric_processing_receipt_line
    MODIFY COLUMN received_meter DECIMAL(14, 3) NULL;
