-- Wirkbetrieb ab 2026-12-07: Zeitkonten auf Null, Testkonto entfernt.
--
-- Die Konten stammen aus Testbuchungen, nicht aus echten Betreuungen. Damit
-- niemand mit Altlasten startet, werden Saldo und Lebenslaufsummen genullt.
-- Die Transaktionshistorie bleibt erhalten (Nachweis der Entstehung) und wird
-- je Konto durch eine Ausgleichsbuchung (`adjustment`) erklärt.
--
-- Das Testkonto darf nicht gelöscht werden, solange seine Chats, Berichte und
-- Meldungen darauf verweisen (ON DELETE RESTRICT). Diese Referenzen stammen
-- ausschließlich aus Tests; sie werden zuerst entfernt, danach das Profil.

DO $$
DECLARE
  v_upstream UUID;
  v_row RECORD;
BEGIN
  SELECT id INTO v_upstream
  FROM public.profiles
  WHERE role = 'admin'
  ORDER BY created_at
  LIMIT 1;

  FOR v_row IN
    SELECT user_id, balance_hours, total_earned_hours, total_spent_hours
    FROM public.timebank_accounts
    WHERE balance_hours <> 0 OR total_earned_hours <> 0 OR total_spent_hours <> 0
  LOOP
    INSERT INTO public.timebank_transactions (
      user_id, type, amount_hours, balance_before_hours, balance_after_hours,
      reference_type, reference_id, description, metadata, created_by
    )
    VALUES (
      v_row.user_id,
      'adjustment',
      -v_row.balance_hours,
      v_row.balance_hours,
      0,
      'go_live_reset',
      gen_random_uuid(),
      'Nullstellung zum Start des Wirkbetriebs',
      jsonb_build_object(
        'reason', 'start_of_production',
        'date', '2026-12-07',
        'earned_before', v_row.total_earned_hours,
        'spent_before', v_row.total_spent_hours
      ),
      v_upstream
    )
    ON CONFLICT (reference_type, reference_id) DO NOTHING;
  END LOOP;

  UPDATE public.timebank_accounts
  SET balance_hours = 0,
      total_earned_hours = 0,
      total_spent_hours = 0,
      last_transaction_at = NOW(),
      updated_at = NOW();
END
$$;

-- Testkonto: erst die sperrenden Verweise, dann das Profil.
DO $$
DECLARE
  v_test UUID := '673a488e-f390-4583-83a6-8d340440b16b';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_test) THEN
    RETURN;
  END IF;

  DELETE FROM public.messages WHERE sender_id = v_test;
  DELETE FROM public.contact_messages WHERE sender_id = v_test;
  DELETE FROM public.hazard_sightings WHERE reporter_id = v_test;
  DELETE FROM public.hazards WHERE reporter_id = v_test;
  DELETE FROM public.missing_pets WHERE reporter_id = v_test;

  DELETE FROM public.bookings
  WHERE seeker_id = v_test OR helper_id = v_test;

  DELETE FROM public.community_events WHERE organizer_id = v_test;

  DELETE FROM public.user_reports
  WHERE reporter_id = v_test OR reported_user_id = v_test;

  DELETE FROM public.profiles WHERE id = v_test;
END
$$;
