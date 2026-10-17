UPDATE fabric_inward_from_weaver fabric_inward
JOIN weft_dispatch dispatch
    ON dispatch.weft_dispatch_id = fabric_inward.weft_dispatch_id
JOIN beam_inward beam
    ON beam.sizing_set_id = dispatch.sizing_set_id
    AND beam.beam_no = dispatch.beam_serial_no
SET fabric_inward.beam_inward_id = beam.beam_inward_id
WHERE fabric_inward.beam_inward_id IS NULL;
