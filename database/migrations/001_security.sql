CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  CONSTRAINT teams_slug_known CHECK (slug IN ('general', 'hr', 'finance', 'engineering'))
);

CREATE TABLE team_document_access (
  team_id uuid NOT NULL REFERENCES teams (id),
  document_team_id uuid NOT NULL REFERENCES teams (id),
  PRIMARY KEY (team_id, document_team_id)
);

CREATE TABLE api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams (id),
  key_hash text NOT NULL UNIQUE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES teams (id),
  title text NOT NULL,
  source_path text NOT NULL UNIQUE,
  version text,
  document_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  section_key text NOT NULL,
  heading text,
  content text NOT NULL,
  ordinal integer NOT NULL,
  embedding vector(384),
  UNIQUE (document_id, section_key)
);

CREATE INDEX sections_embedding_hnsw
  ON sections USING hnsw (embedding vector_cosine_ops);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  team_id uuid REFERENCES teams (id),
  tool text NOT NULL,
  query text NOT NULL DEFAULT '',
  outcome text NOT NULL,
  CONSTRAINT audit_logs_outcome_known CHECK (
    outcome IN ('ok', 'not_found', 'unauthorized', 'refused', 'error')
  )
);

CREATE INDEX audit_logs_created_at ON audit_logs (created_at);

INSERT INTO teams (slug, name)
VALUES
  ('general', 'General'),
  ('hr', 'HR'),
  ('finance', 'Finance'),
  ('engineering', 'Engineering');

INSERT INTO team_document_access (team_id, document_team_id)
SELECT id, id FROM teams;
