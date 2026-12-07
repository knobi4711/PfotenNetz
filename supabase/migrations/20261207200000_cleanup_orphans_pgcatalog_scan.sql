CREATE OR REPLACE FUNCTION public.cleanup_orphaned_verification_files()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_orphan RECORD;
  v_count INTEGER := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the service role can clean verification storage'
      USING ERRCODE = '42501';
  END IF;

  FOR v_orphan IN
    SELECT o.name, o.created_at
    FROM storage.objects AS o
    WHERE o.bucket_id = 'verification-docs'
      AND o.created_at < NOW() - INTERVAL '7 days'
      AND NOT EXISTS (
        SELECT 1 FROM public.verifications AS v WHERE o.name = ANY (v.storage_paths)
      )
  LOOP
    DELETE FROM storage.objects
    WHERE bucket_id = 'verification-docs' AND name = v_orphan.name;
    v_count := v_count + 1;
    RAISE NOTICE 'Verwaisten Nachweis geloescht: % (angelegt %)', v_orphan.name, v_orphan.created_at;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_orphaned_verification_files() FROM PUBLIC;
