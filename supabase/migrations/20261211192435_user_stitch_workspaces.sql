-- Give every Idealy user a separate Stitch project when the server-managed
-- Stitch connector is used. Project IDs are service-role-only metadata.
CREATE TABLE IF NOT EXISTS public.user_stitch_workspaces (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL UNIQUE CHECK (char_length(project_id) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_stitch_workspaces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_stitch_workspaces FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_stitch_workspaces TO service_role;
