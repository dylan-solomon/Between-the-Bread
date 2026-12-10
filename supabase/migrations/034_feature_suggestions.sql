BEGIN;

CREATE TABLE feature_suggestions (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category   TEXT NOT NULL CHECK (category IN ('feature', 'improvement', 'bug', 'sandwich_idea')),
    body       TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 10 AND 1000 AND char_length(body) <= 1000),
    email      TEXT CHECK (char_length(email) <= 254),
    user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    page_path  TEXT CHECK (char_length(page_path) <= 200),
    status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'planned', 'done', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_feature_suggestions_status_created ON feature_suggestions (status, created_at DESC);

ALTER TABLE feature_suggestions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON feature_suggestions FROM anon, authenticated;
GRANT SELECT, UPDATE (status, updated_at), DELETE ON feature_suggestions TO authenticated;

CREATE POLICY "Admins can read feature suggestions"
    ON feature_suggestions FOR SELECT
    USING (is_admin());

CREATE POLICY "Admins can update feature suggestions"
    ON feature_suggestions FOR UPDATE
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY "Admins can delete feature suggestions"
    ON feature_suggestions FOR DELETE
    USING (is_admin());

COMMIT;
