-- Security Advisor 0013_rls_disabled_in_public:
-- public.zz_probe_tbl9 was an empty diagnostic leftover (0 rows, 0 bytes) and
-- is not referenced by any application code or migration. Remove it.
drop table if exists public.zz_probe_tbl9;

-- Diagnostic leftovers from earlier trigger/policy experiments. None of these
-- are used by the application or by any trigger; several were callable by
-- anon as SECURITY DEFINER functions.
drop function if exists public.zz_enforce_v2();
drop function if exists public.zz_enforce_v3();
drop function if exists public.zz_enforce_v4();
drop function if exists public.zz_enforce_v5();
drop function if exists public.zz_probe9();
drop function if exists public.zz_respond(uuid, text);
drop function if exists public.zz_ret();
drop function if exists public.zz_ret2();
drop function if exists public.zz_ret3();
drop function if exists public.zz_c2();
drop function if exists public.zz_t3();
drop function if exists public.zz_v();

-- Empty scratch schema from the same diagnostics, not used by the app.
drop schema if exists zz_mw_py cascade;

-- Refresh the PostgREST schema cache so the removed objects disappear from the API.
notify pgrst, 'reload schema';
