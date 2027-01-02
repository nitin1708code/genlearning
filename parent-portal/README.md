# GEN Learning Parent Portal

Separate React + Supabase project. Admin-created parent logins, guardian/student linking, private
study doubts and admin replies are backed by Supabase Auth and PostgreSQL RLS.

```powershell
npm install
npm run dev
```

Real login: http://127.0.0.1:5183/login

Follow [SETUP.md](SETUP.md) to create a dedicated Supabase project and admin account.
Copy config.example to .env.local and supply only the public URL/publishable key.
No MySQL, Express, custom JWT secret or service-role key is used by the frontend.

- client/src/lib — Supabase client and data adapter
- client/src/pages — parent dashboard and design
- supabase/setup.sql — schema, permissions and transactions
- supabase/admin-setup.sql — first administrator promotion
- supabase/functions/portal-create-parent — secure admin-only parent provisioning
- tests/supabase.test.mjs — PostgreSQL permission tests

Login, parent onboarding, child linking and private doubts are implemented.
Admin coaching updates support drafts, publishing, editing, class/batch audiences and recoverable removal.
Notes, attendance and test-result publishing remain pending. There is no public sample dashboard.

## Installable app

The portal is a PWA with an Install app button, home-screen icons and a public
offline notice. On iPhone, use Safari > Share > Add to Home Screen. Installation
does not remove login requirements. Student data and messages require internet
and are never stored by the service worker. This is a web app, not an APK.

Production domain: **https://portal.genlearning.in**.
See [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel, DNS and Supabase steps.
