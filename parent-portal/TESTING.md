# Parent Portal verification

## Verified on the configured Supabase project

- First administrator exists, is email-confirmed, active, and has the admin role.
- Existing browser session restores successfully and shows Add Parent and Students.
- Add Parent opens. Empty submission is blocked by native required-field validation.
- Password input requires at least 12 characters and identity confirmation is required.
- No browser console errors were observed during these dashboard/form checks.
- Live PostgreSQL test: admin creates student and guardian link; linked parent can
  read the child and submit a private question; admin replies; parent sees the
  reply and answered status; an unrelated parent sees neither child nor question.
  This test used temporary Auth rows inside a transaction that was rolled back.
  It verifies database policies/functions, not Supabase Auth account creation.
- All 15 automated tests pass, including account-creation handler tests with a
  mocked Auth service. These do not replace the live Edge Function submission.
- Previous live checks confirmed public signup disabled and anonymous data/account
  creation denied.

## Remaining interactive checks

1. On Add Parent, create the clearly labeled QA account using a temporary password.
   New credentials must be entered manually under the browser security policy.
2. Confirm the live function accepts the administrator token and shows Child details.
3. Enter synthetic student details and a unique QA admission code. Submit and confirm
   Parent account is ready. Verify the guardian/student link in the database.
4. In a separate browser session, log in with that parent's credentials, verify the
   child is visible, and verify Add Parent and Students are absent.
5. Submit a doubt, reply as admin, refresh as parent, then log out. A protected URL
   must return to login. Attempting to create the same parent again must show a
   duplicate-email error without changing the existing password.

The current live flow is partially verified. Do not label parent creation, fresh
password login, or the complete browser flow as passed until the checks above run.

## Admin inbox update

- Administrators now land on Student Queries, with a separate Admin Portal navigation.
- Live browser check: existing pending query displayed with student name, admission ID,
  parent name and timestamp. Its conversation and reply field opened successfully.
- Answered filter correctly showed no matches for the existing pending query.
- Students directory showed the admission ID; View queries selected that student.
- Empty reply submission is disabled. No reply was sent to a real family during UI checks.
- Fifteen automated tests pass. New PostgreSQL regression covers multiple families in
  the admin inbox, exact student/parent mapping, status changes and parent isolation.
- Inbox refreshes every 20 seconds while visible and on window focus. Manual Refresh
  is also available. Results use 25-row pages; directory reads all accessible students.

## Live answered-query recheck

- User-created query is now Answered. The saved administrator reply appears when
  opening its conversation; pending count is zero. Pending filter returns no rows.
- Browser console contains no errors during the check.
- A read-only PostgreSQL transaction assumed the linked parent identity under the
  authenticated role: saved answer and Answered status were readable, other-family
  conversations were hidden, and parent had no admin permission. Transaction rolled back.
- No new reply was sent and no family records were changed by this check.
- Fresh parent password login was not repeated; this confirms stored reply visibility
  through database policies rather than a new parent browser session.

## Password protection and parent login follow-up

- Opened the live parent-portal Email provider settings. Prevent use of leaked
  passwords is off; the dashboard says it is only available on Pro and above.
  The organization is on Free. No subscription or password was changed.
- Public signup remains off in the live provider settings.
- The existing parent login tab is signed out with empty email/password inputs.
  Fresh parent browser verification requires the user to sign in there. Do not
  count prior SQL policy checks as a completed password-login UI test.
- After parent sign-in, open the existing answered query and verify the saved
  administrator reply, linked child's admission ID, and absence of admin controls.

## Installable PWA verification

- All 20 automated tests and the production build passed.
- Manifest icons are real PNG files with matching dimensions. Start URL is the
  guarded `/parent-portal` route and the app uses standalone display mode.
- Worker tests cover online navigation, offline fallback, cache cleanup, and
  bypass of authentication, cross-origin and API/write requests. Only the public
  offline notice is precached; private responses are never added to Cache Storage.
- Vercel rewrite tests verify that the manifest, worker, icons and offline page
  are served separately from SPA HTML.
- Production preview at port 5184 displayed login and Install app without browser
  console errors. Device installation and a full offline browser reload still
  need the manual acceptance checks in DEPLOYMENT.md on the final HTTPS domain.
- Fresh parent password login remains pending; PWA testing does not replace it.
# Coaching updates verification

Automated PostgreSQL tests cover admin creation and publishing, title/audience validation,
class and batch filtering, selected-child isolation (including siblings), draft privacy,
unpublishing, recoverable removal/restoration, parent write denial, anonymous denial,
and suspension/link revocation. Run `npm test` and `npm run build`.

Manual browser acceptance:
1. Admin > Coaching Updates: save a draft; parent must not see it.
2. Publish to a chosen class/batch. Its linked parent sees the title, details and date
   within 20 seconds on a visible page; a different class/batch must not see it.
3. Edit the update, then Save as draft; verify the parent feed updates and then hides it.
4. Publish again, Remove, then restore from Removed updates. Restoration stays draft.
5. On a phone, check the audience controls and publish buttons; Cancel clears the editor.
6. Disconnect while saving: retain the form and show the error; retry without duplicates.

The new database tests and production build passed. Hosted schema and an admin draft
insert were verified in a rolled-back transaction, leaving no test announcements.
An authenticated browser round trip remains to be checked; no signed-in browser session
was available during this change.
