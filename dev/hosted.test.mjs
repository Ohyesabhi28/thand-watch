import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const dir = mkdtempSync(join(tmpdir(), "thand-hosted-"));
execFileSync(process.execPath, [join(import.meta.dirname, "build.mjs"), dir]);
const src = join(dir, "src");
copyFileSync(
  join(import.meta.dirname, "../src/sweep.mjs"),
  join(src, "sweep.mjs"),
);
writeFileSync(
  join(src, "identity.mjs"),
  'export const config={pool:"offline",client:"test",domain:"test"}; export const authenticate = h => h?.split(" ")[1]',
);
function seed(store) {
  for (const [pk, sk, extra] of [
    ["MEMBERS", "a", { family: "home" }],
    ["MEMBERS", "b", { family: "other" }],
    ["FAMILIES", "home", {}],
    ["FAMILIES", "other", { notifications: true }],
  ])
    store.set(JSON.stringify([pk, sk]), { pk, sk, ...extra });
}
const fake = join(import.meta.dirname, "fake-sdk.mjs");
const outfile = join(src, "offline.mjs");
function compile(target, topic) {
  buildSync({
    stdin: {
      contents:
        "export {handler} from './api.mjs';export {handler as scheduled} from './sweep.mjs';export {rows,messages} from '@aws-sdk/lib-dynamodb'",
      resolveDir: src,
    },
    alias: {
      "@aws-sdk/lib-dynamodb": fake,
      "@aws-sdk/client-dynamodb": fake,
      "@aws-sdk/client-sns": fake,
    },
    define: {
      "process.env.TABLE_NAME": '"offline"',
      "process.env.TOPIC_ARN": JSON.stringify(topic),
      "process.env.MISSED_AFTER_HOURS": '"24"',
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: target,
  });
}
compile(outfile, "mock");
const { handler, scheduled, rows, messages } = await import(
  pathToFileURL(outfile)
);
seed(rows);
function request(rawPath, body, authorization = "Bearer a") {
  return handler({
    headers: { authorization },
    rawPath,
    requestContext: { http: { method: body ? "POST" : "GET" } },
    body,
  });
}
async function api(route, data, status = 200) {
  const r = await request("/api/" + route, JSON.stringify(data));
  assert.equal(r.statusCode, status, r.body);
  return JSON.parse(r.body);
}
test("packaged assets, local-only controls and private files", async () => {
  for (const path of [
    "/",
    "/assets/fw-mic.svg",
    "/care.css",
    "/winter-nav.png",
    "/app.js",
  ]) {
    const res = await request(path);
    assert.equal(res.statusCode, 200, path);
    if (path === "/winter-nav.png") assert.equal(res.isBase64Encoded, true);
    if (path === "/app.js") {
      assert.match(res.body, /Family demo/);
      assert.doesNotMatch(
        res.body,
        /Reset demo|Local preview|Saved on this device|Saved on the local dashboard/,
      );
    }
  }
  assert(!existsSync(join(src, "public", "family.json")));
  await api("reset", {}, 404);
});
test("profiles, SOS, failed submission, pagination and alert transitions", async () => {
  const { id } = await api("elders", { name: "Dadi" }, 201);
  const profile = {
    id,
    name: "Dadi",
    location: "Delhi",
    age: 78,
    contacts: [],
  };
  await api("profile", { ...profile, age: 200 }, 400);
  await api("profile", profile);
  assert.equal(
    (await api("checkin", { elderId: id, text: "hello" })).status,
    "needs_help",
  );
  assert.equal(
    (await api("checkin", { elderId: id, sos: true })).notification,
    "submitted",
  );
  assert.equal(
    (await api("checkin", { elderId: id, text: "simulate-failure" }))
      .notification,
    "failed",
  );
  assert.equal(
    (await api("checkin", { elderId: id, text: "I am okay" })).notification,
    "not_needed",
  );
  const [e] = await api("elders");
  assert.equal(e.age, 78);
  assert.equal(e.history.length, 4);
  assert.equal(e.alerts.length, 3);
  assert.equal(messages.length, 2);
  const response = {
    elderId: id,
    id: e.alerts.find((a) => a.kind === "emergency").id,
    state: "acknowledged",
  };
  await api("respond", { ...response, id: "missing" }, 409);
  await api("respond", { ...response, state: "resolved" }, 409);
  await api("respond", response);
  await api("respond", response, 409);
  await api("respond", { ...response, state: "resolved" });
  assert.equal((await api("elders"))[0].alerts.length, 2);
});
test("IST rollover, scheduled and manual sweep deduplication", async () => {
  const { id } = await api("elders", { name: "Nana" }, 201);
  const elder = [...rows.values()].find((r) => r.id === id);
  elder.lastCheckinAt = new Date(Date.now() - 26 * 3600000).toISOString();
  elder.status = "ok";
  assert.equal(
    (await api("elders")).find((e) => e.id === id).status,
    "waiting",
  );
  assert.deepEqual((await scheduled()).flagged, ["Nana"]);
  assert.deepEqual((await scheduled()).flagged, []);
  await api("elders", { name: "New" }, 201);
  assert.deepEqual((await api("sweep", {})).flagged, ["New"]);
  assert.deepEqual((await api("sweep", {})).flagged, []);
});
test("hosted browser uses packaged handler without contacting external services", async () => {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    channel: process.env.TEST_BROWSER || "msedge",
  });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(5000);
    await p.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.host !== "offline.invalid") return route.abort();
      const res = await request(url.pathname, req.postData());
      await route.fulfill({
        status: res.statusCode,
        headers: res.headers,
        body: res.isBase64Encoded ? Buffer.from(res.body, "base64") : res.body,
      });
    });
    await p.addInitScript(() =>
      sessionStorage.setItem(
        "oidc.user:https://cognito-idp.offline.amazonaws.com/offline:test",
        JSON.stringify({
          access_token: "a",
          token_type: "Bearer",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }),
      ),
    );
    await p.goto("http://offline.invalid/#dashboard");
    await p.waitForSelector(".person");
    assert.equal(await p.getByText("Reset demo").count(), 0);
    await p.click("#navCheckin");
    await p.click(".sos");
    await p.getByText(/Alert submitted/).waitFor();
    await p.click("#navCheckin");
    await p.fill("#text", "simulate-failure");
    await p.click("#send");
    await p.getByText(/Notification submission failed/).waitFor();
  } finally {
    await browser.close();
  }
});

test("without a topic an SOS is still recorded and no notification is submitted", async () => {
  const target = join(src, "no-topic.mjs");
  compile(target, "");
  const offline = await import(pathToFileURL(target));
  seed(offline.rows);
  const post = async (route, body) =>
    JSON.parse(
      (
        await offline.handler({
          headers: { authorization: "Bearer a" },
          rawPath: "/api/" + route,
          requestContext: { http: { method: "POST" } },
          body: JSON.stringify(body),
        })
      ).body,
    );
  const { id } = await post("elders", { name: "Example" });
  const result = await post("checkin", { elderId: id, sos: true });
  assert.equal(result.notification, "not_configured");
  assert.equal(result.recorded, true);
  assert.equal(offline.messages.length, 0);
});

test("family boundaries apply to reads, writes and notification topics", async () => {
  const path = "/api/elders";
  assert.equal((await request(path, null, "")).statusCode, 401);
  assert.equal((await request(path, null, "Bearer stranger")).statusCode, 403);
  const b = (route, body) =>
    request("/api/" + route, JSON.stringify(body), "Bearer b");
  assert.deepEqual(JSON.parse((await b("elders")).body), []);
  const [a] = await api("elders");
  assert.equal(
    (
      await b("profile", {
        id: a.id,
        name: "Changed",
        age: null,
        location: "Delhi",
        contacts: [],
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await b("checkin", { elderId: a.id, sos: true, family: "home" }))
      .statusCode,
    404,
  );
  assert.equal(
    (await b("respond", { elderId: a.id, id: "any", state: "acknowledged" }))
      .statusCode,
    409,
  );
  const { id } = JSON.parse((await b("elders", { name: "Other" })).body);
  await b("checkin", { elderId: id, sos: true });
  assert.match(messages.at(-1).TopicArn, /thand-watch-family-other$/);
  assert.ok(!(await api("elders")).some((x) => x.id === id));
});
