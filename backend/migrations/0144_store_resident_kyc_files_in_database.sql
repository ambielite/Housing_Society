ALTER TABLE public.resident_kyc_documents
  ADD COLUMN IF NOT EXISTS file_data BYTEA;
