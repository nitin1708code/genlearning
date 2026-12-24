# Deployment verification — 24 December 2026

## Passed locally against the connected Supabase project

- Nine automated tests passed. Covers QR route/table validation, cafe-specific page title, stock checks, phone validation, offline checkout, expired trial, and distance calculation.
- Vite production build passed.
- Existing owner session opened the dashboard and loaded the assigned Blue Cup Cafe.
- Registered tables 1–19 appeared in the QR selector. Menu opened at `/menu/blue-cup/3` without customer login and showed the database cafe name in the header and browser title.
- One Coffee at ₹179 was ordered with the note `TEST ORDER - deployment flow verification. Do not prepare.` No customer phone number was supplied and offers consent remained unchecked.
- The real Supabase order appeared in the owner dashboard about 2.2 seconds after clicking Place order. The customer saw confirmation and an empty cart.
- The owner rejected the test order. The Rejected filter displayed its persisted rejected status. Sales stayed ₹0. The test order is retained in the database as an audit record.
- Typing 120 in the radius field survived multiple owner refreshes. The field was restored to 100 without saving.
- An unregistered Table 300 showed a persistent `Table not found` message with Try again, instead of a misleading empty demo menu.

## Fixed during verification

- Owner notices and app-install instructions now render on the owner route.
- Polling no longer resets unchanged settings while typing or overlaps slow refresh requests.
- Production GPS checks use the server's cafe coordinates. The customer no longer compares location with empty client defaults.
- Failed menu loads have a persistent error and retry control.
- Owner order item identity is retained for sales summaries; QR download filenames use the cafe slug.
- Installed owner app starts at `/owner`.

## Still requires real-device verification

- Public HTTPS access, phone-camera QR scan, and a second-device owner/customer test after publishing.
- Android/iPhone installation and offline startup.
- GPS allowed, denied, inaccurate, and outside-radius cases on physical phones.
- Accept → preparing → served lifecycle, stock toggling across devices, trial expiry, two-owner isolation, and concurrent order/load tests.
- Audio alert asset delivery. Live orders remain visible, but sound is not included in this test deployment.

This is a test release, not a claim that every production acceptance case has passed. Platform-wide cafe creation, billing, and owner password changes still use Supabase administration.

## Deployed preview

- URL: https://genlearning-cafe-qr.pleasantluck256.chatgpt.site
- Deployment succeeded on 24 December 2026. Initially owner-only, it was made public after explicit user approval on the same day.
- Opened the deployed `/menu/blue-cup/3` through the owner account. Verified the real cafe title, table and both menu items at ₹179. No browser errors were recorded in this check.
- Checked the deployed menu at 390 × 844 pixels. Restored the browser's original viewport afterward.
- Public access is now enabled. Cookie-free HTTP checks returned 200 without a login redirect for the customer URL and owner app shell. The browser rendered Blue Cup Cafe's Table 3 menu, while a fresh `/owner` tab showed the owner email/password form.
- Anonymous direct Supabase reads of `orders` and `cafes` both returned HTTP 401 after the access change. Public website access does not grant owner database access.
