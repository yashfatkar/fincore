BEGIN;
CREATE TABLE documents (
  slug text PRIMARY KEY,
  title text NOT NULL,
  audience text NOT NULL CHECK (audience IN ('customer','staff')),
  deleted_at timestamptz
);
CREATE TABLE chunks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug text NOT NULL REFERENCES documents(slug),
  content text NOT NULL,
  search tsvector NOT NULL
);
CREATE INDEX ON chunks USING gin (search);
COMMIT;
