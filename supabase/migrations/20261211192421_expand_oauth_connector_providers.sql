-- Keep hosted OAuth storage constraints in sync with the connector providers
-- supported by integration-connect and integration-callback.
ALTER TABLE public.integration_oauth_states
  DROP CONSTRAINT IF EXISTS integration_oauth_states_provider_check;
ALTER TABLE public.integration_oauth_states
  ADD CONSTRAINT integration_oauth_states_provider_check
  CHECK (provider = ANY (ARRAY[
    'github', 'canva', 'figma', 'google', 'google-cloud', 'notion', 'slack',
    'vercel', 'supabase', 'gitlab', 'atlassian', 'discord', 'shopify'
  ]::text[]));

ALTER TABLE public.user_integrations
  DROP CONSTRAINT IF EXISTS user_integrations_provider_check;
ALTER TABLE public.user_integrations
  ADD CONSTRAINT user_integrations_provider_check
  CHECK (provider = ANY (ARRAY[
    'github', 'canva', 'supabase', 'stripe', 'neon', 'figma', 'vercel',
    'notion', 'slack', 'google', 'google-cloud', 'aws', 'cloudflare',
    'gitlab', 'atlassian', 'discord', 'shopify'
  ]::text[]));

GRANT SELECT ON TABLE public.user_integrations TO authenticated;
