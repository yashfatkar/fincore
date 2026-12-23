BEGIN;
CREATE TABLE payment_intents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Each provider message is saved once, so a repeat is ignored
CREATE TABLE webhook_events (
  event_id text PRIMARY KEY,
  intent_id bigint NOT NULL REFERENCES payment_intents(id),
  type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
-- MOCK email and SMS: saved here, never sent to anyone
CREATE TABLE notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  channel text NOT NULL CHECK (channel IN ('email','sms')),
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
