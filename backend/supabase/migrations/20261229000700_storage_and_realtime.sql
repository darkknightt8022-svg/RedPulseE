-- ============================================================================
-- Migration 000700: Supabase Storage Buckets & Realtime Publications
-- REDPULSE Blood Availability and Coordination Platform
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Storage Bucket for Institutional Verification Documents (Private)
-- Path convention: <profile_id>/<document_name>
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verification-documents',
  'verification-documents',
  false,
  5242880, -- 5 MiB
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: Owners can upload, view, and replace their own verification docs; Admins can view all.
CREATE POLICY "verification_docs_select_own_or_admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'verification-documents'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_admin()
    )
  );

CREATE POLICY "verification_docs_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'verification-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "verification_docs_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'verification-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'verification-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "verification_docs_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'verification-documents'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- ----------------------------------------------------------------------------
-- 2. Supabase Realtime Publication
-- Enable live updates for requests, matches, responses, inventory & notifications
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_inventory;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.blood_requests;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.request_matches;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.request_responses;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.donor_appointments;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;
