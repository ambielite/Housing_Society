CREATE TABLE IF NOT EXISTS public.website_residents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  middle_name VARCHAR(100),
  date_of_birth DATE,
  address TEXT,
  profile_photo_data BYTEA,
  profile_photo_mime_type VARCHAR(100),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT website_resident_photo_pair_check CHECK (
    (profile_photo_data IS NULL AND profile_photo_mime_type IS NULL)
    OR (profile_photo_data IS NOT NULL AND profile_photo_mime_type IN ('image/jpeg', 'image/png', 'image/webp'))
  )
);

CREATE INDEX IF NOT EXISTS website_residents_created_at_idx
  ON public.website_residents (created_at DESC);

INSERT INTO public.roles (society_id, name, code, description, is_system_role, status)
VALUES (NULL, 'Website Resident', 'WEBSITE_RESIDENT', 'Resident portal account for the ShubhaNivas website', true, 'ACTIVE')
ON CONFLICT (code) WHERE society_id IS NULL DO NOTHING;
