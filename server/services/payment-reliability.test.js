const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const { validWebhook, settleCoursePayment, reconcileCourse } = require("./coursePayments");
const { validSlot, withSlotLock, conflicts, confirmBooking } = require("./bookingSlots");

test("webhook accepts original signed bytes and rejects modified or unsigned requests", () => {
  const body = Buffer.from('{"event":"payment.captured"}');
  const signature = crypto.createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(validWebhook(body, signature, "test-secret"), true);
  assert.equal(validWebhook(Buffer.from('{}'), signature, "test-secret"), false);
  assert.equal(validWebhook(body, "invalid", "test-secret"), false);
  assert.equal(validWebhook(body, signature, undefined), false);
});

function paymentDb({ failEnrollment = false } = {}) {
  const record = { id: 1, user_id: 5, course_id: 8, amount: 499, status: "created" };
  const state = { enrolled: false, released: 0 };
  let snapshot;
  const connection = {
    async beginTransaction() { snapshot = { status: record.status, enrolled: state.enrolled }; },
    async commit() {},
    async rollback() { record.status = snapshot.status; state.enrolled = snapshot.enrolled; },
    release() { state.released++; },
    async query(sql) {
      if (sql.startsWith("SELECT * FROM payments")) return [[record]];
      if (sql.startsWith("UPDATE payments")) { record.status = "paid"; return [{}]; }
      if (sql.startsWith("INSERT INTO enrollments")) {
        if (failEnrollment) throw new Error("database unavailable");
        state.enrolled = true; return [{}];
      }
      throw new Error("Unexpected query " + sql);
    },
  };
  return { record, state, async getConnection() { return connection; }, async query(sql) {
    if (sql.includes("FROM payments")) return [[{ razorpay_order_id: "order_1" }]];
    if (sql.includes("FROM enrollments")) return [state.enrolled ? [{ id: 1 }] : []];
    throw new Error(sql);
  } };
}
const captured = { id: "pay_1", order_id: "order_1", amount: 49900, currency: "INR", status: "captured" };
test("captured payment enrolls once and webhook redelivery succeeds", async () => {
  const db = paymentDb();
  assert.equal(await settleCoursePayment(db, captured), true);
  assert.equal(await settleCoursePayment(db, captured), true);
  assert.equal(db.state.enrolled, true);
  assert.equal(db.record.status, "paid");
  assert.equal(db.state.released, 2);
});
test("wrong amount and failed enrollment never leave a paid record", async () => {
  const db = paymentDb();
  await assert.rejects(settleCoursePayment(db, { ...captured, amount: 1 }), /amount mismatch/);
  assert.equal(db.record.status, "created");
  const broken = paymentDb({ failEnrollment: true });
  await assert.rejects(settleCoursePayment(broken, captured), /database unavailable/);
  assert.equal(broken.record.status, "created");
  assert.equal(broken.state.released, 1);
});
test("browser recovery finds a captured payment after its callback was lost", async () => {
  const db = paymentDb();
  const provider = { orders: { async fetchPayments() { return { items: [captured] }; } } };
  assert.equal(await reconcileCourse(db, provider, 5, 8), true);
});
test("uncaptured payments do not enroll", async () => {
  const db = paymentDb();
  const provider = { orders: { async fetchPayments() { return { items: [{ ...captured, status: "authorized" }] }; } } };
  assert.equal(await reconcileCourse(db, provider, 5, 8), false);
});
test("booking rejects past dates, impossible calendar dates and invalid times in India", () => {
  const now = Date.parse("2027-01-01T10:00:00+05:30");
  assert.equal(validSlot("2027-01-01", "11:00", now), true);
  assert.equal(validSlot("2027-01-01", "09:00", now), false);
  assert.equal(validSlot("2027-02-30", "11:00", now), false);
  assert.equal(validSlot("2027-01-02", "25:00", now), false);
});

// Emulates transactional row locking and rollback, including concurrent requests.
function slotDb() {
  let queue = Promise.resolve();
  const bookings = [];
  return { bookings, async query() { return [[]]; }, async getConnection() {
    let releaseLock, before;
    return {
      async beginTransaction() {},
      async query(sql) {
        if (sql.startsWith("INSERT INTO mentoring_booking_lock")) {
          const previous = queue;
          queue = new Promise(resolve => { releaseLock = resolve; });
          await previous;
          before = bookings.map(row => ({ ...row }));
          return [{}];
        }
        if (sql.startsWith("UPDATE mentoring_bookings SET status='expired'")) {
          for (const row of bookings) if (row.status === "pending" && row.old) row.status = "expired";
          return [{}];
        }
        if (sql.includes("TIMESTAMP(booking_date")) return [bookings.filter(row => ["pending", "confirmed"].includes(row.status))];
        return [[]];
      },
      async commit() {},
      async rollback() { if (before) bookings.splice(0, bookings.length, ...before); },
      release() { releaseLock?.(); },
    };
  } };
}
test("two concurrent reservations allow only one winner", async () => {
  const db = slotDb();
  const reserve = () => withSlotLock(db, "2027-01-01", async connection => {
    if (await conflicts(connection, "2027-01-01", "11:00")) return false;
    db.bookings.push({ status: "pending" });
    return true;
  });
  assert.deepEqual(await Promise.all([reserve(), reserve()]), [true, false]);
});
test("abandoned holds expire but confirmed sessions keep their slot", async () => {
  const db = slotDb();
  db.bookings.push({ status: "pending", old: true });
  await withSlotLock(db, "2027-01-01", async connection => {
    assert.equal(await conflicts(connection, "2027-01-01", "11:00"), false);
  });
  db.bookings.push({ status: "confirmed", old: true });
  await withSlotLock(db, "2027-01-01", async connection => {
    assert.equal(await conflicts(connection, "2027-01-01", "11:00"), true);
  });
});
test("failed reservation rolls back and releases its lock", async () => {
  const db = slotDb();
  await assert.rejects(withSlotLock(db, "2027-01-01", async () => {
    db.bookings.push({ status: "pending" }); throw new Error("insert failed");
  }), /insert failed/);
  assert.equal(db.bookings.length, 0);
  await withSlotLock(db, "2027-01-01", async () => {});
});

test("late captured payment confirms only a free slot and otherwise records payment review", async () => {
  for (const occupied of [false, true]) {
    let savedStatus;
    const connection = {
      async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
      async query(sql, args) {
        if (sql.startsWith("SELECT * FROM mentoring_bookings")) return [[{ id: 1, status: "expired", booking_time: "11:00:00" }]];
        if (sql.includes("TIMESTAMP(booking_date")) return [occupied ? [{ id: 2 }] : []];
        if (sql.startsWith("UPDATE mentoring_bookings SET status=?")) savedStatus = args[0];
        return [[]];
      },
    };
    const db = {
      async query(sql) { return sql.startsWith("SELECT DATE_FORMAT") ? [[{ date: "2099-01-01" }]] : [[]]; },
      async getConnection() { return connection; },
    };
    assert.equal(await confirmBooking(db, { id: 1 }, "pay_1", "signature"), occupied ? "payment_review" : "confirmed");
    assert.equal(savedStatus, occupied ? "payment_review" : "confirmed");
  }
});
