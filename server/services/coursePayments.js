const crypto = require("crypto");

function validWebhook(body, signature, secret) {
  if (!secret || !Buffer.isBuffer(body) || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha256", secret).update(body).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

async function settleCoursePayment(db, payment) {
  if (payment.status !== "captured" || payment.currency !== "INR") throw new Error("Payment is not captured in INR.");
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT * FROM payments WHERE razorpay_order_id = ? FOR UPDATE", [payment.order_id]);
    const record = rows[0];
    if (!record) { await connection.rollback(); return false; }
    if (payment.amount !== Math.round(Number(record.amount) * 100)) throw new Error("Payment amount mismatch.");
    if (record.status === "paid") { await connection.commit(); return true; }
    if (record.status !== "created") throw new Error("Payment requires review.");
    await connection.query("UPDATE payments SET status='paid', razorpay_payment_id=? WHERE id=?", [payment.id, record.id]);
    await connection.query("INSERT INTO enrollments (user_id,course_id,progress) VALUES (?,?,0) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)", [record.user_id, record.course_id]);
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

async function reconcileCourse(db, razorpay, userId, courseId) {
  const [rows] = await db.query("SELECT razorpay_order_id FROM payments WHERE user_id=? AND course_id=? AND status='created' ORDER BY id DESC LIMIT 10", [userId, courseId]);
  for (const row of rows) {
    const result = await razorpay.orders.fetchPayments(row.razorpay_order_id);
    for (const payment of result.items || []) {
      if (payment.status === "captured") await settleCoursePayment(db, payment);
    }
  }
  const [enrollments] = await db.query("SELECT id FROM enrollments WHERE user_id=? AND course_id=? LIMIT 1", [userId, courseId]);
  return enrollments.length > 0;
}

module.exports = { validWebhook, settleCoursePayment, reconcileCourse };
