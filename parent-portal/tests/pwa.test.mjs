import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const publicDir = new URL("../client/public/", import.meta.url);
const worker = await readFile(new URL("sw.js", publicDir), "utf8");

function harness(network = async () => new Response("online")) {
  const handlers = {};
  const cached = [];
  const deleted = [];
  const cache = {
    add: async (request) => { cached.push(request.url); },
    match: async (url) => url === "/offline.html" ? new Response("public offline notice") : undefined,
  };
  const context = {
    self: { location: { origin: "https://portal.genlearning.in" }, addEventListener: (event, handler) => { handlers[event] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => ["gen-parent-portal-offline-v0", "gen-parent-portal-offline-v1", "other-app"], delete: async (key) => { deleted.push(key); } },
    Request: class extends Request { constructor(url, options) { super(new URL(url, "https://portal.genlearning.in"), options); } },
    Response, URL, fetch: network,
  };
  vm.runInNewContext(worker, context);
  return { handlers, cached, deleted };
}

test("PWA manifest includes real install icons and starts at a protected route", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.webmanifest", publicDir), "utf8"));
  assert.equal(manifest.start_url, "/parent-portal");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  for (const icon of manifest.icons) {
    const data = await readFile(new URL(icon.src.slice(1), publicDir));
    assert.equal(data.subarray(1, 4).toString(), "PNG");
    assert.equal(`${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, icon.sizes);
  }
});

test("worker only precaches the public offline notice and cleans its own old cache", async () => {
  const { handlers, cached, deleted } = harness();
  let task;
  handlers.install({ waitUntil(promise) { task = promise; } });
  await task;
  assert.deepEqual(cached, ["https://portal.genlearning.in/offline.html"]);
  handlers.activate({ waitUntil(promise) { task = promise; } });
  await task;
  assert.deepEqual(deleted, ["gen-parent-portal-offline-v0"]);
});

test("worker leaves authentication, API writes and cross-origin requests untouched", () => {
  const { handlers } = harness();
  for (const request of [
    { method: "POST", mode: "cors", url: "https://portal.genlearning.in/api/reply" },
    { method: "GET", mode: "cors", url: "https://portal.genlearning.in/api/child" },
    { method: "GET", mode: "navigate", url: "https://project.supabase.co/auth/v1/authorize" },
  ]) handlers.fetch({ request, respondWith() { assert.fail("Private/API request intercepted"); } });
});

test("online navigation is never cached and offline navigation returns only public notice", async () => {
  for (const online of [true, false]) {
    const { handlers, cached } = harness(async () => {
      if (!online) throw new TypeError("Offline");
      return new Response("online page");
    });
    let response;
    handlers.fetch({ request: { method: "GET", mode: "navigate", url: "https://portal.genlearning.in/parent-portal" }, respondWith(promise) { response = promise; } });
    assert.equal(await (await response).text(), online ? "online page" : "public offline notice");
    assert.deepEqual(cached, []);
  }
});

test("Vercel SPA fallback does not rewrite install assets to HTML", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const matcher = new RegExp(`^${config.rewrites[0].source}$`);
  for (const path of ["/sw.js", "/manifest.webmanifest", "/offline.html", "/icons/icon-192.png", "/assets/index.js"]) assert.equal(matcher.test(path), false, path);
  for (const path of ["/", "/login", "/parent-portal", "/account/password"]) assert.equal(matcher.test(path), true, path);
});
