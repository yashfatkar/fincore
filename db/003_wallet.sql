BEGIN;
ALTER TABLE transactions ADD COLUMN request_hash text;
CREATE UNIQUE INDEX one_wallet_per_user ON accounts (user_id, currency) WHERE type = 'wallet';
INSERT INTO accounts (type) SELECT 'system' WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE type = 'system');
COMMIT;
