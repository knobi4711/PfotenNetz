-- Marktplatz: Interessenanfragen müssen beantwortbar sein.
--
-- Bisher konnte jemand Interesse bekunden, und die Anfrage verschwand für
-- immer: Status `answered` wurde von keiner Stelle gesetzt, und es gab keinen
-- Weg, eine Antwort zu hinterlegen. Diese Migration ergänzt genau diesen Weg,
-- ohne einen zweiten Chat zu bauen.

ALTER TABLE public.marketplace_inquiries
  ADD COLUMN IF NOT EXISTS response TEXT,
  ADD COLUMN IF NOT EXISTS responded_at TIMESTAMPTZ;

-- Anfragen zu eigenen Angeboten: für die Besitzer:in des Angebots.
CREATE OR REPLACE FUNCTION public.list_own_marketplace_inquiries()
RETURNS TABLE (
  inquiry_id UUID,
  listing_id UUID,
  listing_title TEXT,
  listing_kind TEXT,
  requester_name TEXT,
  message TEXT,
  status TEXT,
  response TEXT,
  created_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    inquiry.id,
    listing.id,
    listing.title,
    listing.kind::text,
    COALESCE(NULLIF(BTRIM(profile.display_name), ''), 'Nachbar:in') AS requester_name,
    inquiry.message,
    inquiry.status,
    inquiry.response,
    inquiry.created_at,
    inquiry.responded_at
  FROM public.marketplace_inquiries inquiry
  JOIN public.marketplace_listings listing ON listing.id = inquiry.listing_id
  LEFT JOIN public.profiles profile ON profile.id = inquiry.requester_id
  WHERE listing.owner_id = auth.uid()
  ORDER BY inquiry.created_at DESC;
$$;

-- Eigene Anfragen: für die anfragende Person. Zeigt die Antwort der Besitzer:in.
CREATE OR REPLACE FUNCTION public.list_my_marketplace_inquiries()
RETURNS TABLE (
  inquiry_id UUID,
  listing_id UUID,
  listing_title TEXT,
  listing_kind TEXT,
  owner_name TEXT,
  message TEXT,
  status TEXT,
  response TEXT,
  created_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    inquiry.id,
    listing.id,
    listing.title,
    listing.kind::text,
    COALESCE(NULLIF(BTRIM(profile.display_name), ''), 'Nachbar:in') AS owner_name,
    inquiry.message,
    inquiry.status,
    inquiry.response,
    inquiry.created_at,
    inquiry.responded_at
  FROM public.marketplace_inquiries inquiry
  JOIN public.marketplace_listings listing ON listing.id = inquiry.listing_id
  LEFT JOIN public.profiles profile ON profile.id = listing.owner_id
  WHERE inquiry.requester_id = auth.uid()
  ORDER BY inquiry.created_at DESC;
$$;

-- Antwort der Besitzer:in. Nur sie darf antworten; die Anfrage wird damit
-- beantwortet und gilt als erledigt.
CREATE OR REPLACE FUNCTION public.respond_marketplace_inquiry(
  p_inquiry_id UUID,
  p_response TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  trimmed TEXT := NULLIF(BTRIM(p_response), '');
BEGIN
  IF trimmed IS NULL THEN
    RAISE EXCEPTION 'Bitte gib eine Antwort ein.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.marketplace_inquiries inquiry
    JOIN public.marketplace_listings listing ON listing.id = inquiry.listing_id
    WHERE inquiry.id = p_inquiry_id
      AND listing.owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Diese Anfrage gehört nicht zu deinen Angeboten.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.marketplace_inquiries
  SET response = trimmed,
      responded_at = NOW(),
      status = 'answered'
  WHERE id = p_inquiry_id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_own_marketplace_inquiries() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_my_marketplace_inquiries() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.respond_marketplace_inquiry(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.list_own_marketplace_inquiries() TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_marketplace_inquiries() TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_marketplace_inquiry(UUID, TEXT) TO authenticated;
