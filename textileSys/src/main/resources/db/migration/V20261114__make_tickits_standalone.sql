ALTER TABLE tickits
    MODIFY COLUMN party_id BIGINT NULL;

ALTER TABLE tickits
    DROP INDEX uk_tickit_party,
    ADD CONSTRAINT uk_tickit_name UNIQUE (tickit_name);
