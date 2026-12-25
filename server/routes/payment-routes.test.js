const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const express = require("express");

test("server payment routes load without Razorpay keys and direct enrollment is denied", async () => {
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  const dbPath = require.resolve("../config/db");
  const authPath = require.resolve("../middleware/authMiddleware");
  require.cache[dbPath] = { id: dbPath, loaded: true, exports: { query() { throw new Error("Enrollment must not write to database"); } } };
  require.cache[authPath] = { id: authPath, loaded: true, exports: (req, res, next) => { req.user = { userId: 1 }; next(); } };
  const payments = require("./paymentRoutes");
  const app = express();
  app.post("/webhook", express.raw({ type: "application/json" }), payments.webhook);
  app.use(express.json());
  app.use("/enrollments", require("./enrollments"));
  app.use("/payments", payments);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const denied = await fetch(base + "/enrollments/1", { method: "POST" });
    assert.equal(denied.status, 403);
    const unavailable = await fetch(base + "/payments/reconcile", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"courseId":1}' });
    assert.equal(unavailable.status, 503);
    process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
    const crypto = require("node:crypto");
    for (const [body, signed, status] of [
      ['{"event":"payment.authorized"}', true, 200],
      ['{"event":"payment.authorized"}', false, 400],
      ['null', true, 400],
      ['{broken', true, 400],
      ['{"event":"payment.captured","payload":{}}', true, 400],
    ]) {
      const signature = signed ? crypto.createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex") : "invalid";
      const result = await fetch(base + "/webhook", { method: "POST", headers: { "Content-Type": "application/json", "x-razorpay-signature": signature }, body });
      assert.equal(result.status, status);
    }
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  } finally { await new Promise(resolve => server.close(resolve)); }
});

function checkoutHarness() {
  const source = fs.readFileSync(path.join(__dirname, "../../client/src/pages/coursedetail.jsx"), "utf8");
  const begin = source.indexOf("  const handleEnroll = async () => {");
  const end = source.indexOf("\n  };", begin) + "\n  };".length;
  const state = { busy: false, error: "", options: null };
  const context = {
    localStorage: { getItem: () => "test-token" },
    navigate() {}, isEnrolled: false, course: { id: 1, title: "Course" },
    setEnrolling: value => { state.busy = value; },
    setError: value => { state.error = value; }, setIsEnrolled() {},
    checkPayment: async () => false, loadCheckout: async () => {}, API_URL: "https://example.test", console,
    fetch: async () => ({ ok: true, json: async () => ({ keyId: "test", order: { id: "order_1", amount: 100, currency: "INR" } }) }),
    window: { Razorpay: function(options) { state.options = options; this.open = () => {}; this.on = () => {}; } },
  };
  vm.createContext(context);
  vm.runInContext(source.slice(begin, end) + "\nglobalThis.enroll = handleEnroll;", context);
  return { context, state };
}
test("closing checkout re-enables enrollment", async () => {
  const { context, state } = checkoutHarness();
  await context.enroll();
  assert.equal(state.busy, true);
  state.options.modal.ondismiss();
  assert.equal(state.busy, false);
});
test("verification network failure is shown and does not reject outside the handler", async () => {
  const { context, state } = checkoutHarness();
  await context.enroll();
  context.fetch = async () => { throw new Error("network disconnected"); };
  await state.options.handler({ razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "test" });
  assert.match(state.error, /Check payment/);
  assert.equal(state.busy, false);
});
