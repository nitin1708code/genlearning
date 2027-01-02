# Parent Portal — Supabase setup

## Current project status

- Project: **parent-portal**, Mumbai (ap-south-1), Free plan at creation.
- Organization: **np747560@gmail.com's Org**.
- Project reference: **ythiwotadomswyyszhrs**.
- Dashboard: https://supabase.com/dashboard/project/ythiwotadomswyyszhrs
- Database tables, RLS and write functions: deployed. Do NOT rerun setup.sql here.
- portal-create-parent Edge Function: deployed with JWT verification enabled.
- Local .env.local: configured with project URL and publishable key.
- Auth Site URL: https://portal.genlearning.in (saved and verified in Supabase).
- Allowed recovery URLs: https://portal.genlearning.in/account/password and
  http://127.0.0.1:5183/account/password (local testing).
- Email/password enabled; anonymous sign-in disabled.
- Public signup is disabled and verified through the live Auth settings endpoint.
  Only administrators can provision parent accounts. Existing users can still log in.
- First admin: **np747560@gmail.com**. Account created, email verified, role admin,
  and access active. Browser session successfully opens the administrator dashboard.
- Vercel project: parent-portal in np747560-9905, connected to this repository's
  main branch and parent-portal folder. Domain: portal.genlearning.in.
- Custom SMTP is not configured. Production deployment still needs verification;
  the initial public URL check returned DEPLOYMENT_NOT_FOUND.

### Administrator access

Open http://127.0.0.1:5183/login and sign in with your existing administrator
credentials. Use **Add Parent** for subsequent parent accounts. The first admin
is already created; do not repeat bootstrap or admin-setup.sql.

Live checks: Auth endpoint responds 200; anonymous student reads and anonymous
parent-account creation return 401. All five public tables have RLS enabled.
20 automated tests and the production build passed. The Auth advisor reports
leaked-password protection disabled; the Email provider settings confirm that this
feature requires Pro or above and is unavailable on this project's Free plan.
Signed-in admin dashboard and required-field validation are verified. Live database
child linking, family isolation and question/reply checks passed in a rolled-back
transaction. Actual parent Auth account creation and a fresh parent browser login
remain pending; see TESTING.md.

### Leaked-password protection

Checked the dedicated project's Authentication > Sign In / Providers > Email.
**Prevent use of leaked passwords** is off. The dashboard explicitly restricts it
to Pro and above. No paid upgrade was made. If you choose to upgrade, enable that
switch, save, then check the Auth security advisor again. Until enabled, do not
describe the portal as rejecting known leaked passwords. The account creation
form's 12-character minimum is a separate length check, not a breach check.

The remaining numbered sections are reference instructions for a fresh project.


The separate parent-portal project now uses React + Supabase Auth + PostgreSQL.
The previous Express, MySQL and custom JWT code has been removed. The separate parent-portal
cloud database is configured. The cafe-Qr project is unrelated and was not modified.

## 1. Create a dedicated Supabase project

Open https://supabase.com/dashboard and create a new project named parent-portal.
Choose a nearby available region and wait for it to finish provisioning.
Keep the database password in your password manager. It is not needed by this frontend.

If you already created MySQL accounts or records, keep that database backed up.
This change does not automatically import them or transfer their passwords.

## 2. Create the portal tables and access policies

In the NEW project, open SQL Editor > New query.
Copy all of supabase/setup.sql into the editor and run it once.
It creates profiles, students, guardian links, conversations, messages, RLS policies
and transactional write functions. It does not insert sample family records.
The script runs in one transaction. If it fails, fix the reported error and retry.
Do not rerun it over an already installed portal schema.
Keep portal_private out of the Data API exposed schemas. Expose public only.

## 3. Add the public connection settings

Get Project URL and a publishable key from the project's Connect/API keys settings.
Open parent-portal/.env.local (next to package.json) and fill in:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Use config.example if creating the file from scratch. Do not put a secret/service_role
key or database password in any VITE_ variable. The file is ignored by Git.
The old DB_*, JWT_SECRET and PORTAL_ADMIN_EMAILS settings are no longer used.

## 4. Configure Auth

Enable Email/password in Authentication settings.
Disable public signups and anonymous sign-ins for this invitation-only portal.
For local development set Site URL to http://127.0.0.1:5183.
Add http://127.0.0.1:5183/account/password to the redirect URL allowlist.
If using localhost instead, allow http://localhost:5183/account/password too.
For deployment add https://YOUR_DOMAIN/account/password and set the production Site URL.
Configure custom SMTP for delivering invitations and password-reset emails to parents.
The default mail sender has recipient/rate limitations. Test delivery before onboarding.

## 5. Create the first administrator

Authentication > Users > Add user > Create new user.
Enter your admin email and a strong temporary password. Confirm the email after
verifying the owner. The SQL trigger automatically creates a parent profile.

Open supabase/admin-setup.sql. Replace YOUR_ADMIN_EMAIL with that same email,
edit the name if needed, and run it in SQL Editor. Confirm the result lists the
correct admin. Roles are stored in portal_profiles, never in editable user metadata.

## 6. Run locally

```powershell
cd "C:\Users\Nitin Kumar\OneDrive\Desktop\genlearning\parent-portal"
npm install
npm run dev
```

Sign in at http://127.0.0.1:5183/login using the administrator account.
Only port 5183 is required now. Stop an earlier dev server with Ctrl+C before
restarting. After editing .env.local, restart npm run dev.

## 7. Deploy parent account creation once

Deploy the portal-create-parent Edge Function to this SAME portal project.
In Supabase Dashboard > Edge Functions > Deploy a new function > Via Editor:

1. Name the function portal-create-parent.
2. Paste supabase/functions/portal-create-parent/index.ts into index.ts.
3. Add a file named handler.mjs and paste the corresponding local file.
4. Keep JWT verification enabled, then deploy.

The function uses Supabase's built-in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
server secrets. Never copy the service role into .env.local or Vercel frontend settings.
It verifies the session and the live active admin role before creating a parent.
If the portal tables or function are missing, the form displays an error instead
of reporting a successful account creation. No additional SQL change is required
when the original setup.sql has already been installed.

### Daily onboarding: use the portal, not the Supabase dashboard

1. Sign in as administrator and select **Add Parent**.
2. Enter the parent's name, email and a temporary password (at least 12 characters,
   at most 72 UTF-8 bytes). Verify their identity/email against admission records.
3. Select **Create Parent Login**, then enter the child's details.
4. Select **Add Child & Finish**. Share the /login URL and credentials privately.
5. The parent signs in and sees only their linked child and private conversations.

Passwords are not displayed in the success response or saved in application tables.
The parent can change their password from the key icon or /account/password.
Forgot password on the login screen requires working Supabase mail delivery.
Creating an account with a verified temporary password does not send an email.

An existing email is not overwritten. Use **Students** to add another child for an
existing parent. If account creation succeeded but child linking failed, the account
is retained; retry the child details or finish from Students with that same email.
Only the first administrator needs the manual setup in step 5.

## 8. Access controls and operations

To suspend portal access immediately, set portal_profiles.active=false for that UID
in SQL Editor. To revoke one child link set portal_guardians.active=false for that
user_id/student_id. Policies check these live records even with an existing token.
Supabase session logout clears the local session; use suspension for immediate
account-wide data blocking. Do not delete Auth accounts to substitute for revocation.
Only SQL Editor/service-side administration can change role or active fields.

Multiple guardian links can be inserted by the trusted administrator in SQL Editor
using the existing child ID, guardian Auth UID and admin UID. A second guardian sees
shared academic identity, but cannot read the first guardian's private conversations.

## 9. Deploy to Vercel

Target domain: **https://portal.genlearning.in**. Follow [DEPLOYMENT.md](DEPLOYMENT.md)
for the separate Vercel project, exact DNS steps, installable PWA and release checks.
The domain and hosted Auth URLs still need configuration; a Git push alone does
not activate them.

Set the project's Root Directory to parent-portal, build command npm run build,
and Output Directory dist. Add the two VITE_SUPABASE_* environment variables in
Vercel before deployment. vercel.json supplies SPA rewrites. Update Supabase Auth
Site URL and allowed password redirect URLs to the final HTTPS domain.
No Express server, MySQL host or separate API URL is required.

## Tests and release status

Run npm test and npm run build in this folder.
The SQL tests run the actual setup script in local PostgreSQL via PGlite, with
simulated Supabase Auth roles. They cover parent isolation, admin writes, forged
role changes, private messages, duplicate requests, validation rollback, suspension,
revocation and anonymous requests. Edge Function tests also check admin-only creation,
input limits, duplicate accounts, and password/role handling. They do not test hosted
Auth email delivery or replace a real two-browser login test.

After creating the project, repeat the same flows on Supabase and run its Security
Advisor. Test two parents, a second guardian, browser refresh, reset email delivery,
a failed network request and logout before using real family data.

The existing first-phase features are migrated. Notes upload, attendance, tests,
homework, reports, teacher assignments and notifications remain future increments.
No Storage bucket has been created because uploads are not implemented yet.
The public design preview and sample data have been removed. All dashboard routes require login.

References:
- https://supabase.com/docs/guides/auth/quickstarts/react
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/auth/auth-smtp

## End-to-end acceptance check

- Open /, /preview and /parent-portal in a signed-out browser: all lead to login.
- Sign in as admin: Add Parent and Students are visible, including before any child exists.
- Create a parent, link a child, and use a separate browser profile to sign in as that parent.
- Parent sees the linked child and cannot see admin controls or other families.
- Parent sends a doubt; admin selects that student, opens the thread and replies.
- Refresh the parent dashboard: reply is visible. Sign out and verify protected pages close.
- Attempt a duplicate email: no password reset or duplicate account occurs.
- Submit an invalid/duplicate admission code: fix and retry; no orphan student is created.
- Disconnect internet while creating: the error remains visible and the form can be retried.

Function deployment reference: https://supabase.com/docs/guides/functions/quickstart-dashboard

## Administrator workspace

After login, admins open Student Queries rather than a parent dashboard. All student
questions are listed with student name, admission ID and parent name. Filter by student
or status, open a query to reply, or use Students > View queries. Admission ID is the
student record identifier; it is not a separate login. Parents log in with email.

The inbox uses existing RLS-protected tables; no additional SQL migration is required.

## Coaching updates

For a NEW project, run `supabase/setup.sql` first, then
`supabase/migrations/20270102131022_coaching_updates.sql` in SQL Editor.
The coaching migration is already applied to the dedicated hosted parent-portal project.
Do not rerun the initial setup on an existing database.

Admin login > Coaching Updates > enter title and details > select type and audience
(all linked students, class, or class + batch) > Publish update.
Save as draft hides an update from parents, including a previously published update.
Edit changes the existing update. Remove hides it; Removed updates > Restore as draft
recovers it without immediately publishing it again.

Parents see published updates matching their selected child. Updates refresh every
20 seconds while the page is visible and when the window regains focus. They are
in-app updates, not email or push notifications. The parent feed shows the latest 100.
RLS restricts writing to active admins and reads to active linked families.
