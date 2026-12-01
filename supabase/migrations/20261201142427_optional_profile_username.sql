BEGIN;
SET LOCAL lock_timeout = '5s';

-- Optional public-facing handle on the existing profile. The existing
-- row-level policies still enforce ownership and administrator read access.
ALTER TABLE public.profiles
  ADD COLUMN username text,
  ADD CONSTRAINT profiles_username_format
    CHECK (username IS NULL OR username COLLATE "C" ~ '^[a-z0-9_]{3,24}$');

CREATE UNIQUE INDEX profiles_username_unique ON public.profiles (username)
WHERE username IS NOT NULL;

GRANT SELECT (username), UPDATE (username) ON public.profiles TO authenticated;

COMMIT;
