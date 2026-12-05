-- Web-of-Trust: Helfer:innen bestätigen sich gegenseitig.
--
-- Das ist der Weg zum Vertrauens-Badge, der sich ohne Administration skaliert:
-- zwei bereits verifizierte Helfer:innen bürgen persönlich für eine Person, die
-- sie real getroffen haben. Der Betreiber prüft nur Stichproben und Meldungen.
--
-- Regeln (bewusst streng, weil eine Bürgschaft eine Aussage über eine Person ist):
--   * bürgen darf nur, wer selbst verifiziert ist (`trust_level = 'silver'`)
--   * nicht für sich selbst, nicht für bereits Verifizierte
--   * höchstens 2 aktive Bürgschaften pro Person
--   * 30 Tage Abstand zwischen zwei neuen Bürgschaften
--   * zwei aktive Bürgschaften heben `basic` → `silver` (`verified_via = 'community'`)
--   * eine erloschene Bürgschaft kann das Badge wieder nehmen
--   * eine Bürgschaft als „Identität geprüft" zu behandeln ist ausgeschlossen:
--     `verified_via` wird nur auf `community` gesetzt, nie auf `identity`
--   * für besonders sensible Daten (exakte Adresse) zählt allein `identity`

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE t.typname = 'vouch_status' AND n.nspname = 'public') THEN
    CREATE TYPE public.vouch_status AS ENUM ('active', 'revoked', 'rejected');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.helper_vouches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vouchee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vouchee_trust_before TEXT NOT NULL,
  vouch_status public.vouch_status NOT NULL DEFAULT 'active',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoke_reason TEXT,
  CONSTRAINT helper_vouches_no_self CHECK (voucher_id <> vouchee_id),
  CONSTRAINT helper_vouches_note_length CHECK (note IS NULL OR char_length(note) <= 500),
  CONSTRAINT helper_vouches_revoke_consistency CHECK (
    (vouch_status = 'active' AND revoked_at IS NULL)
    OR (vouch_status <> 'active' AND revoked_at IS NOT NULL)
  )
);

-- Nur eine aktive Bürgschaft pro Paar.
CREATE UNIQUE INDEX IF NOT EXISTS helper_vouches_active_pair_idx
  ON public.helper_vouches(voucher_id, vouchee_id)
  WHERE vouch_status = 'active';

CREATE INDEX IF NOT EXISTS helper_vouches_vouchee_active_idx
  ON public.helper_vouches(vouchee_id)
  WHERE vouch_status = 'active';

CREATE INDEX IF NOT EXISTS helper_vouches_voucher_active_idx
  ON public.helper_vouches(voucher_id, created_at DESC)
  WHERE vouch_status = 'active';

ALTER TABLE public.helper_vouches ENABLE ROW LEVEL SECURITY;

-- Bürgschaften sind nicht öffentlich: Beteiligte und Admins dürfen sie lesen,
-- geschrieben wird ausschließlich über die RPCs unten.
DROP POLICY IF EXISTS "Vouch participants read vouches" ON public.helper_vouches;
CREATE POLICY "Vouch participants read vouches"
  ON public.helper_vouches FOR SELECT TO authenticated
  USING (voucher_id = auth.uid() OR vouchee_id = auth.uid() OR public.is_admin());

REVOKE ALL ON public.helper_vouches FROM anon;
GRANT SELECT ON public.helper_vouches TO authenticated;

CREATE OR REPLACE FUNCTION public.count_active_vouches(p_profile_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::INTEGER
  FROM public.helper_vouches
  WHERE vouchee_id = p_profile_id AND vouch_status = 'active';
$$;

REVOKE ALL ON FUNCTION public.count_active_vouches(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.count_active_vouches(UUID) TO authenticated;

-- Setzt das Vertrauensprofil nach jeder Änderung einer Bürgschaft neu.
CREATE OR REPLACE FUNCTION public.recalculate_community_verification(p_profile_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active INTEGER;
  v_role TEXT;
  v_trust TEXT;
BEGIN
  SELECT role, trust_level INTO v_role, v_trust
  FROM public.profiles WHERE id = p_profile_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_trust = 'basic' THEN
    SELECT COUNT(*) INTO v_active
    FROM public.helper_vouches
    WHERE vouchee_id = p_profile_id AND vouch_status = 'active';

    IF v_active >= 2 THEN
      UPDATE public.profiles
      SET trust_level = 'silver', verified_via = 'community', updated_at = NOW()
      WHERE id = p_profile_id;
    END IF;
  ELSIF v_trust = 'silver' THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles WHERE id = p_profile_id AND verified_via = 'identity'
    ) THEN
      -- Die erteilte Identitätsprüfung lässt sich nicht wegvotieren.
      RETURN;
    END IF;

    SELECT COUNT(*) INTO v_active
    FROM public.helper_vouches
    WHERE vouchee_id = p_profile_id AND vouch_status = 'active';

    IF v_active < 2 THEN
      UPDATE public.profiles
      SET trust_level = 'basic', updated_at = NOW()
      WHERE id = p_profile_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_community_verification(UUID) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.vouch_for_helper(p_helper_id UUID, p_note TEXT DEFAULT NULL)
RETURNS public.helper_vouches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_voucher public.profiles;
  v_vouchee public.profiles;
  v_active INTEGER;
  v_last_vouch TIMESTAMPTZ;
  v_row public.helper_vouches;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_helper_id IS NULL OR p_helper_id = auth.uid() THEN
    RAISE EXCEPTION 'Du kannst nicht für dich selbst bürgen.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_voucher FROM public.profiles WHERE id = auth.uid();
  SELECT * INTO v_vouchee FROM public.profiles WHERE id = p_helper_id;

  IF v_voucher.verified_via IS NULL THEN
    RAISE EXCEPTION 'Bürgen dürfen nur verifizierte Helfer:innen.' USING ERRCODE = '42501';
  END IF;
  IF v_vouchee.id IS NULL OR v_vouchee.role NOT IN ('helper', 'admin') THEN
    RAISE EXCEPTION 'Diese Person bietet aktuell keine Hilfe an.' USING ERRCODE = '22023';
  END IF;
  IF v_vouchee.verified_via IS NOT NULL THEN
    RAISE EXCEPTION 'Diese Person ist bereits verifiziert.' USING ERRCODE = '22023';
  END IF;
  IF public.is_blocked_between(auth.uid(), p_helper_id) THEN
    RAISE EXCEPTION 'Diese Person ist für dich nicht erreichbar.' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_active
  FROM public.helper_vouches
  WHERE voucher_id = auth.uid() AND vouch_status = 'active';

  IF v_active >= 2 THEN
    RAISE EXCEPTION 'Du hast bereits zwei aktive Bürgschaften. Mehr wäre keine persönliche Empfehlung mehr.'
      USING ERRCODE = '22023';
  END IF;

  SELECT MAX(created_at) INTO v_last_vouch
  FROM public.helper_vouches
  WHERE voucher_id = auth.uid();

  IF v_last_vouch IS NOT NULL AND v_last_vouch > NOW() - INTERVAL '30 days' THEN
    RAISE EXCEPTION 'Zwischen zwei Bürgschaften müssen 30 Tage liegen. Nächste Bürgschaft ab %.',
      to_char(v_last_vouch + INTERVAL '30 days', 'DD.MM.YYYY')
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.helper_vouches (voucher_id, vouchee_id, vouchee_trust_before, note)
  VALUES (auth.uid(), p_helper_id, v_vouchee.trust_level, NULLIF(BTRIM(p_note), ''))
  RETURNING * INTO v_row;

  PERFORM public.recalculate_community_verification(p_helper_id);
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.vouch_for_helper(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vouch_for_helper(UUID, TEXT) TO authenticated;

-- Widerrufen darf die bürgende Person (freiwillig, etwa nach einer Enttäuschung)
-- oder die Administration (Meldung bestätigt). `p_as_admin` trennt beide Fälle
-- nur für die Protokollierung, die Berechtigung wird serverseitig geprüft.
CREATE OR REPLACE FUNCTION public.revoke_vouch(p_vouch_id UUID, p_reason TEXT DEFAULT NULL)
RETURNS public.helper_vouches
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.helper_vouches;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.helper_vouches WHERE id = p_vouch_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bürgschaft nicht gefunden' USING ERRCODE = 'P0002';
  END IF;
  IF v_row.vouch_status <> 'active' THEN
    RAISE EXCEPTION 'Diese Bürgschaft ist bereits erloschen.' USING ERRCODE = '22023';
  END IF;
  IF v_row.voucher_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Diese Bürgschaft kannst du nicht widerrufen.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.helper_vouches
  SET vouch_status = CASE WHEN public.is_admin() AND v_row.voucher_id IS DISTINCT FROM auth.uid()
                          THEN 'rejected'::public.vouch_status
                          ELSE 'revoked'::public.vouch_status END,
      revoked_at = NOW(),
      revoked_by = auth.uid(),
      revoke_reason = NULLIF(BTRIM(p_reason), '')
  WHERE id = p_vouch_id
  RETURNING * INTO v_row;

  PERFORM public.recalculate_community_verification(v_row.vouchee_id);
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_vouch(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_vouch(UUID, TEXT) TO authenticated;

-- Wer bürgt für mich, und auf wen darf ich Einfluss nehmen?
CREATE OR REPLACE FUNCTION public.list_my_vouches()
RETURNS TABLE (
  vouch_id UUID,
  direction TEXT,
  counterpart_id UUID,
  counterpart_name TEXT,
  counterpart_verified_via TEXT,
  note TEXT,
  status public.vouch_status,
  created_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.id,
    CASE WHEN v.voucher_id = auth.uid() THEN 'given' ELSE 'received' END,
    CASE WHEN v.voucher_id = auth.uid() THEN v.vouchee_id ELSE v.voucher_id END,
    COALESCE(counterpart.display_name, 'Nachbar:in'),
    counterpart.verified_via,
    v.note,
    v.vouch_status,
    v.created_at,
    v.revoked_at
  FROM public.helper_vouches AS v
  JOIN public.profiles AS counterpart
    ON counterpart.id = CASE WHEN v.voucher_id = auth.uid() THEN v.vouchee_id ELSE v.voucher_id END
  WHERE v.voucher_id = auth.uid() OR v.vouchee_id = auth.uid()
  ORDER BY v.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.list_my_vouches() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_my_vouches() TO authenticated;

-- Stichprobe: wer durch die Community verifiziert ist, und durch wen.
CREATE OR REPLACE FUNCTION public.admin_list_community_verifications()
RETURNS TABLE (
  vouchee_id UUID,
  display_name TEXT,
  email TEXT,
  role TEXT,
  trust_level TEXT,
  verified_via TEXT,
  active_vouches INT,
  vouchers JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review community verifications' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.display_name,
    p.email,
    p.role,
    p.trust_level,
    p.verified_via,
    public.count_active_vouches(p.id),
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'vouch_id', v.id,
            'voucher_id', v.voucher_id,
            'voucher_name', voucher.display_name,
            'voucher_verified_via', voucher.verified_via,
            'note', v.note,
            'created_at', v.created_at
          )
          ORDER BY v.created_at
        )
        FROM public.helper_vouches AS v
        JOIN public.profiles AS voucher ON voucher.id = v.voucher_id
        WHERE v.vouchee_id = p.id AND v.vouch_status = 'active'
      ),
      '[]'::jsonb
    )
  FROM public.profiles AS p
  WHERE p.verified_via = 'community'
     OR EXISTS (
       SELECT 1 FROM public.helper_vouches v
       WHERE v.vouchee_id = p.id AND v.vouch_status = 'active'
     )
  ORDER BY p.trust_level DESC, p.display_name;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_community_verifications() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_community_verifications() TO authenticated;

-- ---------------------------------------------------------------------------
-- Admin-Workflow für die Identitätsprüfung bleibt die zweite Stufe
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_review_helper_verification(
  p_verification_id UUID,
  p_status verification_status,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.verifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_verification public.verifications;
  v_approved_count INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review helper verifications';
  END IF;
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Verification status must be approved or rejected';
  END IF;

  UPDATE public.verifications
  SET status = p_status, reviewed_by = auth.uid(), reviewed_at = NOW(),
    rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(TRIM(p_rejection_reason), '') ELSE NULL END,
    updated_at = NOW()
  WHERE id = p_verification_id
    AND type IN ('id_document', 'liability_insurance') AND status = 'pending'
  RETURNING * INTO v_verification;

  IF NOT FOUND THEN RAISE EXCEPTION 'Pending helper verification not found'; END IF;

  SELECT COUNT(*) INTO v_approved_count FROM public.verifications
  WHERE user_id = v_verification.user_id
    AND type IN ('id_document', 'liability_insurance') AND status = 'approved';

  IF v_approved_count = 2 THEN
    UPDATE public.profiles
    SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'helper' END,
      trust_level = 'silver', verified_via = 'identity', updated_at = NOW()
    WHERE id = v_verification.user_id;
  END IF;
  RETURN v_verification;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_helper_verification(UUID, verification_status, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_helper_verification(UUID, verification_status, TEXT) TO authenticated;

-- Bestehende Silver-Profile ohne Herkunft sind historisch alle über die
-- ID-Prüfung entstanden (Migration 20261205120000 hat sie so markiert).

CREATE OR REPLACE FUNCTION public.admin_list_helper_verifications()
RETURNS TABLE (
  verification_id UUID,
  user_id UUID,
  email TEXT,
  display_name TEXT,
  profile_role TEXT,
  trust_level TEXT,
  verification_type verification_type,
  verification_status verification_status,
  storage_paths TEXT[],
  created_at TIMESTAMPTZ,
  rejection_reason TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can review helper verifications';
  END IF;

  RETURN QUERY
  SELECT v.id, v.user_id, p.email, p.display_name, p.role, p.trust_level,
    v.type, v.status, v.storage_paths, v.created_at, v.rejection_reason
  FROM public.verifications AS v
  JOIN public.profiles AS p ON p.id = v.user_id
  WHERE v.type IN ('id_document', 'liability_insurance') AND v.status = 'pending'
  ORDER BY v.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_helper_verifications() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_helper_verifications() TO authenticated;
