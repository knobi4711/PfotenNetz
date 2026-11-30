-- Tote und defekte Datenbankfunktionen entfernen.
--
-- `get_active_hazards_in_radius` (Fassung aus 016) wird von keiner Stelle mehr
-- aufgerufen; der Gefahrenradar nutzt ausschließlich
-- `get_active_hazards_in_radius_v2`. Die alte Fassung ist zudem defekt:
-- `round(double precision, integer)` existiert in Postgres nicht, sie würde
-- also bei jedem Aufruf mit einer Zeile fehlschlagen.
--
-- `get_user_stats` (ebenfalls 016) wird ebenfalls nirgends verwendet, gibt
-- `bigint` zurück, obwohl `integer` deklariert ist, und erlaubt jeder
-- angemeldeten Person die Statistik einer beliebigen anderen Person abzufragen.
-- Bis es einen echten Bedarf mit sauberer RLS-Fassung gibt, bleibt es weg.

DROP FUNCTION IF EXISTS public.get_active_hazards_in_radius(
  DOUBLE PRECISION,
  DOUBLE PRECISION,
  NUMERIC
);

DROP FUNCTION IF EXISTS public.get_user_stats(UUID);
