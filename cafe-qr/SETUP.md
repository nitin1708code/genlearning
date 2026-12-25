# Cafe QR app setup and next steps

## Menu photo upload

Owner → Menu → Add/Edit item → Upload item photo accepts JPG, PNG and WebP up to 5 MB. Wait for the preview, then save the menu item. Photos use a responsive 4:3 center-cropped frame without stretching; the editor preview shows the entire image. Original files are uploaded without compression. Replacing a photo does not delete the old stored file.

The connected Supabase project has the `cafe-menu` public image bucket and `cafe_menu_owner_insert` policy applied. Uploads are restricted to the authenticated owner's cafe-ID folder. Customers can read the public menu photos. Frontend changes require Git push and Vercel deployment. End-to-end file upload still needs a browser test with an owner account.

## Current status

The app is **public for customer testing** at https://genlearning-cafe-qr.pleasantluck256.chatgpt.site. Customer QR links open without ChatGPT or cafe login. The `/owner` dashboard requires the assigned Supabase owner email and password. Public access was approved and enabled on 24 December 2026.

`cafe-qr/.env.local` contains the Supabase Project URL and publishable/anon key. It was excluded from the private deployment source repository. No service-role key is used. Nine automated tests and the production build passed. The deployed `/menu/blue-cup/3` page loaded real menu data with the correct café name and table, with no browser errors during the check. Its layout was checked at a 390px phone viewport.

A live test using the local UI and real Supabase placed a ₹179 order for Blue Cup Cafe, Table 3. It appeared on the owner screen in about 2.2 seconds, cleared the customer's cart, and was then rejected by the owner. It is retained with the note `TEST ORDER - deployment flow verification. Do not prepare.` No customer phone was supplied. The owner dashboard currently lists 19 registered tables. See `DEPLOYMENT-TESTS.md` for passed checks and remaining device tests.

## Next — test on actual phones

1. Public access is enabled. Anonymous HTTP checks returned 200 without a login redirect. The browser displayed the cafe menu, and a fresh `/owner` tab displayed the email/password login form. Anonymous direct reads of `cafes` and `orders` remained blocked with HTTP 401.
2. Open `/menu/blue-cup/3` in a signed-out browser on a second phone. It must show the menu without ChatGPT or café login.
3. Open `/owner` on the deployed website and sign in with the existing Supabase owner email/password. Localhost login sessions do not transfer to the new website address.
4. Download fresh table QR codes from the **deployed** owner dashboard, not localhost. Scan a QR on a second device and place a clearly marked test order. Confirm the table, price, receipt and owner status updates.
5. Test phone GPS allowed/denied/outside-radius, sold-out items, trial expiry and two-owner data separation before real customer use. Audio alerts are pending asset delivery; keep the order dashboard visible during this test release.

The frontend source for this preview was committed and pushed to its dedicated private Sites repository at `88a96c4079140bb449f8a56b9186e00f8c1dcf2f`. This deployment did not push or change the existing GenLearning or Chess Academy production deployments. `.deploy/` contains the isolated hosting checkout and is ignored by the main repository.

## Step 4 - Create the first owner account

1. Open Supabase **Authentication > Users > Add user > Create new user**. Enter the cafe owner's email and a temporary password. Ensure the account is confirmed. Use a separate email for each owner.
2. Copy the new user's **UUID**. For your first test, you can make an account for yourself. Send each owner their email and temporary password privately.
3. Confirm **Authentication > Providers > Email** has email/password sign-in enabled.

`/owner` requires both a valid account and a cafe assigned to its UUID. A user without an assigned cafe sees `No café is assigned to this account`.

## Step 5 - Create the cafe, tables and initial menu

You have already inserted a cafe. That creates its identity and owner assignment, but it does not create any physical tables. The earlier QR screen generated links for Table 1-30 without checking the database. Those links could display `Table not found` when scanned. The owner QR screen now lists only registered tables and does not offer a QR download until a table exists. The website root `/` no longer silently opens Table 3. It asks the customer to scan a table QR. Each registered table QR contains its own `/menu/{cafe-slug}/{table-number}` path.

If you installed `schema.sql` before this improvement, run this one-time grant in Supabase **SQL Editor**. It lets an authenticated owner add tables only to their assigned cafe through row-level security.

```sql
grant insert on public.cafe_tables to authenticated;
```

The same command is saved in `supabase/enable-table-management.sql`. Refresh `/owner`, open **Table QR**, enter the cafe's table count and select **Add missing tables**. If the cafe has 12 tables, enter `12`. The app creates Tables 1-12 and then offers their QR codes. Running it again adds only missing numbers. The app currently does not delete tables that already have orders.

To check the number of registered tables in Supabase, replace the slug and run:

```sql
select c.slug, count(t.id) as registered_tables
from public.cafes c left join public.cafe_tables t on t.cafe_id=c.id
where c.slug='blue-cup'
group by c.slug;
```

If you want to create tables with SQL instead of the owner screen, replace `blue-cup` and run:

```sql
insert into public.cafe_tables (cafe_id,number)
select id,n from public.cafes cross join generate_series(1,12) n
where slug='blue-cup'
on conflict (cafe_id,number) do nothing;
```

For a new cafe, open the Supabase **SQL Editor** and replace `OWNER_AUTH_USER_UUID`, the cafe slug and cafe name before running the full example below. A slug must be unique, lowercase and contain only letters, numbers or hyphens.

```sql
insert into public.cafes (slug,name,owner_id,trial_ends_at)
values ('blue-cup','Blue Cup Cafe','OWNER_AUTH_USER_UUID',now()+interval '14 days');

insert into public.cafe_tables (cafe_id,number)
select id,n from public.cafes cross join generate_series(1,12) n
where slug='blue-cup';

insert into public.menu_items (cafe_id,name,description,category,price_paise,available,vegetarian)
select id,'Cappuccino','Freshly brewed','Coffee',18000,true,true
from public.cafes where slug='blue-cup';
```

`price_paise=18000` means ₹180. The example creates Tables 1-12. Change the table count to match the cafe. A cafe with no menu items has an empty menu. A QR for a table that was not inserted returns `Table not found`.

Verify the new cafe with a read-only SQL query.

```sql
select c.slug,c.name,c.trial_ends_at,
  (select count(*) from public.cafe_tables t where t.cafe_id=c.id) as tables,
  (select count(*) from public.menu_items m where m.cafe_id=c.id) as menu_items
from public.cafes c where c.slug='blue-cup';
```

For this example, expect one row showing 12 tables and one menu item.

## Step 6 - Test the owner and customer flow

1. Restart Vite after editing `.env.local`. Run `npm run dev` from `cafe-qr`. Open `http://localhost:4180/owner` and sign in with the owner email and temporary password.
2. In the owner **Menu** tab, add or edit an item. In **Table QR**, select Table 3 and download the QR. Its URL should end in `/menu/blue-cup/3`. The QR URL uses the signed-in owner's assigned cafe slug.
3. Open the customer URL in a second tab. The customer sees only the menu and ordering controls. Add an item and place a test order. It should appear on the owner screen within about 3 seconds. Check table number, items, total, phone and status controls.
4. Test on two actual devices after deployment to a public HTTPS URL. A phone generally cannot use your computer's `localhost`. Print QR codes only after testing the final public URL.

If the menu says `Cafe not found`, check the slug and cafe insert. If it says `Table not found`, add that table number. If the owner signs in but has no cafe, check `owner_id` against the Auth user's UUID. For order failures, read the message and inspect the browser Network tab for the failing RPC.

## Step 7 - Add each additional cafe

Repeat steps 4-6 for every owner. Create one Supabase Auth user and one assigned cafe row per owner. Row-level security restricts orders and customer phone numbers to that cafe's owner. Manage trial and subscription end dates from Supabase. Owners cannot edit them in the app. Without a valid trial or subscription, new orders are blocked.

The current app has an owner dashboard. Platform-wide administration still uses the Supabase Dashboard and SQL Editor. An admin website for creating accounts, automated billing and an owner password-change flow remain to be built. Never put a Supabase service role key in `.env.local` or share it with owners.

## Tests before distributing QR codes

Run `npm test` and `npm run build` from `cafe-qr`. Manual cases are in `Cafe_QR_Testing_Guide.pdf`. Test a real order from a second phone, outside and denied location permission, sold-out items, two rapid orders from one table, an expired trial and two owner accounts to verify data separation. Offers consent starts unchecked. Review applicable privacy requirements before collecting real customer numbers.
