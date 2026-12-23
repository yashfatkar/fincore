BEGIN;
ALTER TABLE users ADD COLUMN mfa_enabled boolean NOT NULL DEFAULT false;
CREATE TABLE otp_challenges (
  id uuid PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used_at timestamptz
);
COMMIT;
