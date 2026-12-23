const HOLD_MINUTES = 15;
const schemaPromises = new WeakMap();

function ensureSchema(db) {
  if (!schemaPromises.has(db)) {
    const promise = db.query(`CREATE TABLE IF NOT EXISTS mentoring_booking_lock (
      id TINYINT PRIMARY KEY
    ) ENGINE=InnoDB`).catch(error => { schemaPromises.delete(db); throw error; });
    schemaPromises.set(db, promise);
  }
  return schemaPromises.get(db);
}

function validSlot(date, time, now = Date.now()) {
  if (typeof date !== "string" || typeof time !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(time)) return false;
  const midnight = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return false;
  return Date.parse(date + "T" + time.slice(0, 5) + ":00+05:30") > now;
}

async function withSlotLock(db, date, action) {
  await ensureSchema(db);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query("INSERT INTO mentoring_booking_lock (id) VALUES (1) ON DUPLICATE KEY UPDATE id=VALUES(id)");
    await connection.query("SELECT id FROM mentoring_booking_lock WHERE id=1 FOR UPDATE");
    await connection.query(`UPDATE mentoring_bookings SET status='expired' WHERE status='pending' AND created_at <= DATE_SUB(NOW(), INTERVAL ${HOLD_MINUTES} MINUTE)`);
    const result = await action(connection);
    await connection.commit();
    return result;
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}

async function conflicts(connection, date, time, excludeId = 0) {
  const [rows] = await connection.query(`SELECT id FROM mentoring_bookings
    WHERE booking_date BETWEEN DATE_SUB(?, INTERVAL 1 DAY) AND DATE_ADD(?, INTERVAL 1 DAY)
    AND id<>? AND status IN ('pending','confirmed')
    AND TIMESTAMP(booking_date,booking_time) < DATE_ADD(TIMESTAMP(?,?), INTERVAL 60 MINUTE)
    AND DATE_ADD(TIMESTAMP(booking_date,booking_time), INTERVAL duration_minutes MINUTE) > TIMESTAMP(?,?) LIMIT 1 FOR UPDATE`, [date, date, excludeId, date, time, date, time]);
  return rows.length > 0;
}

async function confirmBooking(db, booking, paymentId, signature) {
  // Read the date as a string to avoid server timezone conversion.
  const [dates] = await db.query("SELECT DATE_FORMAT(booking_date, '%Y-%m-%d') AS date FROM mentoring_bookings WHERE id=?", [booking.id]);
  return withSlotLock(db, dates[0].date, async connection => {
    const [rows] = await connection.query("SELECT * FROM mentoring_bookings WHERE id=? FOR UPDATE", [booking.id]);
    const current = rows[0];
    if (["confirmed", "payment_review"].includes(current.status)) return current.status;
    const occupied = await conflicts(connection, dates[0].date, current.booking_time, booking.id);
    const status = occupied || !validSlot(dates[0].date, current.booking_time) ? "payment_review" : "confirmed";
    await connection.query("UPDATE mentoring_bookings SET status=?, razorpay_payment_id=?, razorpay_signature=? WHERE id=?", [status, paymentId, signature, booking.id]);
    return status;
  });
}

module.exports = { HOLD_MINUTES, validSlot, withSlotLock, conflicts, confirmBooking };
