UPDATE fabric_inward_from_weaver fabric_inward
JOIN beam_inward beam
    ON beam.beam_inward_id = fabric_inward.beam_inward_id
SET fabric_inward.weaver_name = CASE
    WHEN TRIM(beam.stored_at) REGEXP '^[Ww]eaver[[:space:]]*\\('
        THEN TRIM(SUBSTRING_INDEX(SUBSTRING_INDEX(TRIM(beam.stored_at), '(', -1), ')', 1))
    WHEN TRIM(beam.stored_at) REGEXP '\\([[:space:]]*[Ww]eaver[[:space:]]*\\)$'
        THEN TRIM(SUBSTRING_INDEX(TRIM(beam.stored_at), '(', 1))
    ELSE TRIM(beam.stored_at)
END
WHERE fabric_inward.beam_inward_id IS NOT NULL
    AND beam.stored_at IS NOT NULL
    AND TRIM(beam.stored_at) <> '';
