# Deploy Parent Portal at portal.genlearning.in

## 1. Create a separate Vercel project

Import `nitin1708code/genlearning` and use branch `main`.
Do not change the existing main website's Vercel project.

| Setting | Value |
| --- | --- |
| Project name | parent-portal |
| Root Directory | parent-portal |
| Framework | Vite |
| Install command | npm ci |
| Build command | npm run build |
| Output Directory | dist |

Add these Production environment variables using the values in your local
`parent-portal/.env.local` (the file is intentionally not pushed):

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Use the dedicated `ythiwotadomswyyszhrs` Supabase project. Never put a database
password, service_role key or secret key in Vercel frontend variables. Deploy,
then verify the generated Vercel URL opens the login page.

## 2. Connect your subdomain

In the NEW project's Settings > Domains, add `portal.genlearning.in`.
At your DNS provider, create the **CNAME** record shown by Vercel:

- Name/Host: `portal`
- Target/Value: copy the exact project-specific target Vercel shows.

Do not use a guessed CNAME target or change records for the main website, email,
chess or cafe. Resolve conflicting records only for the `portal` hostname.
Wait for Vercel to show Valid Configuration and issue HTTPS, then visit
https://portal.genlearning.in/login.

## 3. Configure Supabase production URLs

In the dedicated Parent Portal project > Authentication > URL Configuration:

- Site URL: `https://portal.genlearning.in`
- Add redirect URL: `https://portal.genlearning.in/account/password`
- Keep `http://127.0.0.1:5183/account/password` for local development if needed.
- Avoid wildcard production redirect URLs.

Keep public signup and anonymous sign-in disabled. Parent accounts are created
through the administrator's Add Parent form. Existing accounts and child links
remain in the same database; do not rerun schema/bootstrap scripts.

Custom SMTP is still required for reliable reset emails. Test a real reset email
before handing accounts to families. Supabase leaked-password protection remains
unavailable on the current Free plan; enabling it requires Pro or above.

## 4. Install and verify

1. Open the HTTPS domain in Android Chrome or desktop Chrome/Edge. Click **Install app**
   when the browser offers installation. If the prompt is unavailable, use the
   browser's Install app / Add to Home screen menu.
2. On iPhone/iPad, use Safari > Share > Add to Home Screen.
3. Launch the installed app: signed-out visitors must see login. Sign in as a
   parent and open an answered query. Check the student ID and saved admin reply.
4. Confirm parents cannot access Add Parent or other families; admin sees Student Queries.
5. After one online visit, disconnect and reopen/reload the app. The public offline
   notice should appear. Reconnect and click Try again.
6. Sign out: protected routes must return to login. Verify no private API responses
   or student records are present in DevTools > Application > Cache Storage.

The PWA worker only caches `/offline.html`. It does not cache student information,
queue messages, or claim successful writes while offline. Installation availability
depends on the browser. The development server does not register a service worker;
test the production build (`npm run build`, then `npm start`) or the HTTPS deployment.

Git push uploads the code; it does not create a Vercel project, configure DNS or
change the Supabase URLs. Complete the steps above before sharing the domain.

References:
- https://vercel.com/docs/domains/working-with-domains/add-a-domain
- https://web.dev/learn/pwa/installation-prompt
