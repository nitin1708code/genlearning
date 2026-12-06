# Apromotion

An independent service discovery and campaign platform. Its public page lists useful services and lets people submit a request for help; the private email/password workspace lets you manage service listings, incoming requests, audiences, contacts, and WhatsApp campaigns. It runs as its own Node service and does not depend on the chess academy app.

## Run locally

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and set a real `ADMIN_EMAIL` and unique `ADMIN_PASSWORD` (at least 12 characters). Keep `COOKIE_SECURE=false` for local HTTP only.
3. From this folder, run `npm install` once, then `npm run dev`.
4. Open the public React site at `http://localhost:4178/`. Use `/admin` for the workspace sign-in; Vite forwards that route and all `/api` requests to the Node server on the port configured by `PORT` in `.env` (the current local configuration uses `4177`).

The public site is built from React components in `src/components/` and separate JSX page components in `src/pages/`. For production, run `npm run build` before `npm start`; the Node server serves `dist/` and the existing admin workspace.

The server stores service listings, incoming requests, contacts, audiences, campaign records, and send results in `data/workspace.json`. Keep `data/` private and attach a persistent disk when deploying. Public service requests are separate from marketing consent and are not automatically added to contact audiences. The login session is held in memory, so a server restart signs the admin out. `/` is public; `/admin` is the private management dashboard.

## WhatsApp Business connection

Live sending requires a Meta WhatsApp Business Platform Cloud API setup. Add these server environment variables in the deployment service; never put them in browser code:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_API_VERSION` (for example, a supported `vNN.0` version from Meta)

The app loads only approved WhatsApp templates and sends template messages to selected contacts with recorded opt-in. A successful API response means submitted to WhatsApp, not confirmed delivered. Add a Meta webhook before relying on delivery/read receipts; those are not currently wired into the campaign screen. The app requires a consent source for every contact marked opted-in and excludes all other contacts from sends.

## Deploy separately

Create a separate Node web service from this repository and set its root directory to `Apromotion`, build command blank, and start command `npm start`. Configure the environment variables above, set `COOKIE_SECURE=true`, and attach a private persistent disk mounted at `/var/data` with `DATA_DIR=/var/data`. Use HTTPS. Add the desired subdomain to this service's custom domains and configure the DNS record it provides. This service has its own login and data file and does not share the chess academy application's runtime or database. The public service page is at `/`; the private sign-in page is at `/admin`.

## Contact CSV format

Required columns: `name`, `phone`. Optional columns: `opted_in`, `consent_source`, `audiences`. Use `true` in `opted_in` only when the person agreed to receive these WhatsApp updates. `consent_source` should describe where/when they agreed. Separate multiple audience names with `|`.

```csv
name,phone,opted_in,consent_source,audiences
Sam,+919876543210,true,Website signup on 2026-12-05,Chess learners|Parents
```

Only opted-in rows with a consent source can receive campaigns. Contacts imported without consent remain saved but are excluded from campaigns.
