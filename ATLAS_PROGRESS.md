# Amstreem Atlas — staging progress

Updated: 2026-12-01

## Current phase
Reference-driven unified workspace expansion on `atlas-next` only.

## Environment and protected boundaries
- Repository: `AMSTREEM/amstreem-personal-os`
- Staging branch: `atlas-next`
- Staging service: `amstreem-atlas-staging`
- Staging URL: https://amstreem-atlas-staging.onrender.com
- Production branch `audit-and-hardening` and production service remain untouched.
- Do not modify `client/src/components/QuranMushafReader.tsx`, Qur’an fonts/assets, or frozen Mushaf styles.
- Do not modify `server.js` APIs, Supabase schemas/data, Auth, or RLS for this phase.
- Preserve strict faith separation.

## Existing foundation confirmed
- Life Planner, Student OS, Second Brain, and Finance/SyncSpend modes.
- Shared tasks/projects, notes, reading library, habits, expenses, focus, and study workflows.
- Responsive desktop companion rail and mobile shell.

## Completed in this phase
- Added an Atlas Studio starter system for Content Hub, Travel Planner, Training System, Subscription Review, and Book Tracker.
- Content, travel, training, and subscription starters create a project and linked starter tasks using existing authenticated Atlas endpoints.
- Book Tracker adds a book to the existing reading library.
- Added responsive card and creation UI; integrated it into Brain & Study.
- No database migration or new server endpoint was introduced.
- Service-worker shell cache advanced to v21.
- Added focused architecture tests for the starter workflows.

## Verification and deployment
- Code has been committed to `atlas-next`.
- Render staging auto-deploy is disabled; a manual deploy is required after this push.
- Build/typecheck/test verification is pending the staging deploy.
- Do not call this phase live until Render reports a successful deployment.

## Remaining work
1. Run staging build, typecheck, tests, and audit through Render.
2. Fix any failures before declaring the feature ready.
3. Review authenticated desktop/tablet/mobile behavior.
4. Expand the reference systems beyond starter templates only where existing data models support real persistence without unsafe schema changes.
5. Keep all work isolated from production.
