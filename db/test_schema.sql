-- Everything here is rolled back, so no test data stays
BEGIN;
DO $$
DECLARE u bigint; a bigint; b bigint; t bigint;
BEGIN
  INSERT INTO users (email, role) VALUES ('test@example.com','customer') RETURNING id INTO u;
  INSERT INTO accounts (user_id, type) VALUES (u,'wallet') RETURNING id INTO a;
  INSERT INTO accounts (type) VALUES ('system') RETURNING id INTO b;
  INSERT INTO transactions (created_by, idempotency_key) VALUES (u,'k1') RETURNING id INTO t;

  INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
  VALUES (t,a,'INR','credit',100), (t,b,'INR','debit',100);
  SET CONSTRAINTS ALL IMMEDIATE;
  RAISE NOTICE 'PASS 1: balanced entry accepted';

  BEGIN
    INSERT INTO ledger_entries (transaction_id, account_id, currency, direction, amount)
    VALUES (t,a,'INR','credit',50);
    RAISE EXCEPTION 'FAIL: unbalanced entry accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
    RAISE NOTICE 'PASS 2: unbalanced entry blocked';
  END;

  BEGIN
    UPDATE ledger_entries SET amount = 1;
    RAISE EXCEPTION 'FAIL: ledger was edited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM LIKE 'FAIL%' THEN RAISE; END IF;
    RAISE NOTICE 'PASS 3: editing blocked';
  END;

  BEGIN
    INSERT INTO transactions (created_by, idempotency_key) VALUES (u,'k1');
    RAISE EXCEPTION 'FAIL: duplicate accepted';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS 4: duplicate request blocked';
  END;
END $$;
ROLLBACK;
