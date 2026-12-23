BEGIN;
CREATE TABLE beneficiaries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  beneficiary_user_id bigint NOT NULL REFERENCES users(id),
  nickname text NOT NULL,
  UNIQUE (user_id, beneficiary_user_id),
  CHECK (user_id <> beneficiary_user_id)
);
CREATE TABLE disputes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id bigint NOT NULL REFERENCES transactions(id),
  raised_by bigint NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','rejected','refunded')),
  resolved_by bigint REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_open_dispute ON disputes (transaction_id) WHERE status = 'open';
-- A transaction can be reversed only once
CREATE TABLE reversals (
  original_id bigint PRIMARY KEY REFERENCES transactions(id),
  reversal_id bigint NOT NULL REFERENCES transactions(id),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
