# Payment and booking recovery

Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on the API server. The API can start without them, but checkout will be unavailable.

For automatic course enrollment after a customer closes their browser, configure a Razorpay webhook for `payment.captured` at `https://api.genlearning.in/api/payments/webhook`. Set the webhook's secret as `RAZORPAY_WEBHOOK_SECRET` on the API server. This secret is separate from the API key secret. Never put it in frontend environment variables or Git.

Course checkout also checks the customer's recent pending orders against Razorpay when they return to the course page, choose Check payment, or start checkout again. This recovery works without the webhook. Webhook delivery and repeated verification are idempotent. Existing pending orders remain recoverable.

Mentoring holds expire after 15 minutes. The next reservation or payment confirmation expires old holds inside the same transaction that locks booking availability. Confirmed bookings do not expire. Overlapping one-hour bookings, including overlaps across midnight, share a database lock. Expiry releases availability without deleting the original payment order.

If payment confirmation arrives after a hold expires, the booking can still be confirmed if its future slot remains free. If that slot is unavailable or has passed, the booking becomes `payment_review`. My Bookings tells the customer to contact support for rescheduling or a refund. Refunds are not automatic. Support must review these records and handle the captured payment.

The booking service creates `mentoring_booking_lock` on first use. If the production database account lacks CREATE privileges, run `migrations/202612_payment_booking_lock.sql` using the database administrator account before deployment. This table works with the existing MySQL/TiDB schema and does not alter existing bookings.

Run `npm test --prefix server` and `npm run build --prefix client` from the project root. Regression tests use mocked Razorpay and database connections, including a row-lock simulation. They do not make real payments or replace a staging MySQL/TiDB and Razorpay sandbox test. In staging, verify closing checkout, payment capture followed by a lost browser callback, webhook redelivery, two simultaneous overlapping bookings, hold expiry, and late payment review.
