# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Database

There is no local Supabase stack. All database work targets the linked remote project:
use `supabase migration list` as preflight, then `supabase db push`, `supabase db lint
--linked`, and `supabase gen types typescript --linked --schema public`. Never run
`supabase start`, `supabase db reset`, or expect Docker/Postgres locally. Migrations and
SQL checks are verified against the remote project.

## Release rule

After every mobile app release (version bump in `apps/mobile/app.json`), always rebuild and
redeploy the web app too. `apps/web` injects the app version from `apps/mobile/app.json` at
build time, so the dashboard only shows the new version after a fresh web deploy. The full
workflow is in `deployment/README.md` ("App-Release mit Web-Abgleich").
