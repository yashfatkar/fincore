BEGIN;
-- Only request details are saved, not the question or answer
CREATE TABLE ai_requests (
  id uuid PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  prompt_version text NOT NULL,
  status text NOT NULL CHECK (status IN ('ok','error')),
  latency_ms integer NOT NULL,
  feedback smallint CHECK (feedback IN (-1,1)),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
