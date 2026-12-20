// Local preview server: serves the real page and assets, and implements the same API with local storage.
// No AWS calls. Run: node dev/server.mjs   (default http://localhost:8787)
import http from "node:http";
import { fileURLToPath } from "node:url";
import { existsSync, writeFileSync, renameSync, readFileSync } from "node:fs";
import { triage } from "../src/triage.mjs";

import { buildSync } from "esbuild";
const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL("./app.jsx", import.meta.url))],
  bundle: true,
  write: false,
  minify: true,
  jsx: "automatic",
}).outputFiles[0].text;
const src = (p) => new URL(`../src/${p}`, import.meta.url);
const PORT = Number(process.env.PORT || 8787);

const file =
  process.env.FAMILY_FILE ||
  fileURLToPath(new URL("./family.json", import.meta.url));
let elders = new Map(
  existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [],
);
function save() {
  writeFileSync(file + ".tmp", JSON.stringify([...elders]), { mode: 0o600 });
  renameSync(file + ".tmp", file);
}
const day = (iso) =>
  new Date(Date.parse(iso) + 19800000).toISOString().slice(0, 10);
function rollover() {
  const today = day(new Date().toISOString());
  for (const e of elders.values())
    if (e.day !== today)
      Object.assign(e, {
        day: today,
        status: "waiting",
        lastText: "",
        reasons: [],
      });
}
function record(e, kind, message) {
  const event = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    kind,
    message,
    state: kind === "ok" ? null : "open",
  };
  e.history.unshift(event);
  save();
}

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "content-type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const pub = (e) => ({
  ...e,
  alerts: e.history.filter((a) => a.state && a.state !== "resolved"),
});

function sweep(onlyWaiting) {
  const flagged = [];
  for (const e of elders.values()) {
    if (onlyWaiting && e.status !== "waiting") continue;
    if (e.status === "no_response") continue;
    e.status = "no_response";
    e.reasons = ["no check-in received"];
    record(e, "no_response", `No response: ${e.name}`);
    flagged.push(e.name);
  }
  return flagged;
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const chunks = [];
    let bytes = 0;
    req.on("data", (c) => {
      bytes += c.length;
      if (bytes <= 300000) chunks.push(c);
    });
    req.on("end", () => {
      if (bytes > 300000) return send(res, 413, { error: "Upload too large" });
      let body = {};
      try {
        body = chunks.length
          ? JSON.parse(Buffer.concat(chunks).toString())
          : {};
      } catch {
        return send(res, 400, { error: "invalid JSON" });
      }
      const p = url.pathname;
      if (!body || typeof body !== "object")
        return send(res, 400, { error: "Invalid body" });
      rollover();
      if (req.method === "POST" && p === "/api/profile") {
        const elder = elders.get(body.id);
        if (!elder)
          return send(res, 404, { error: "Profile no longer exists." });
        const { name, age, location, photo, contacts } = body;
        const valid = (s, n) => typeof s === "string" && s.length <= n;
        if (
          !valid(name, 60) ||
          !name.trim() ||
          !valid(location, 100) ||
          !(
            age === null ||
            (Number.isInteger(age) && age >= 1 && age <= 125)
          ) ||
          !valid(photo, 250000) ||
          (photo &&
            !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)) ||
          !Array.isArray(contacts) ||
          contacts.length > 8 ||
          contacts.some(
            (c) =>
              !c ||
              !valid(c.name, 60) ||
              !c.name.trim() ||
              !valid(c.relationship, 40) ||
              !valid(c.phone, 30) ||
              !/^\+?[\d ()-]+$/.test(c.phone) ||
              !/^\d{7,15}$/.test(c.phone.replace(/\D/g, "")),
          )
        )
          return send(res, 400, {
            error:
              "Check the profile fields. Contact numbers need 7–15 digits.",
          });
        const next = {
          ...elder,
          name: name.trim(),
          age,
          location: location.trim(),
          photo,
          contacts: contacts.map(({ name, relationship, phone }) => ({
            name: name.trim(),
            relationship: relationship.trim(),
            phone: phone.trim(),
          })),
        };
        elders.set(elder.id, next);
        try {
          save();
        } catch {
          elders.set(elder.id, elder);
          return send(res, 500, { error: "Could not save changes." });
        }
        return send(res, 200, { saved: true });
      }
      if (req.method === "POST" && p === "/api/respond") {
        const a = elders
          .get(body.elderId)
          ?.history.find((x) => x.id === body.id);
        if (
          !a ||
          !a.state ||
          { open: "acknowledged", acknowledged: "resolved" }[a.state] !==
            body.state ||
          !body.state
        )
          return send(res, 409, {
            error: "Alert changed. Refresh and try again.",
          });
        a.state = body.state;
        a[a.state + "At"] = new Date().toISOString();
        save();
        return send(res, 200, a);
      }
      if (
        req.method === "GET" &&
        ["/thand-watch.png", "/winter-nav.png"].includes(p)
      ) {
        res.writeHead(200, {
          "content-type": "image/png",
          "cache-control": "private, max-age=3600",
        });
        return res.end(readFileSync(new URL("." + p, import.meta.url)));
      }
      if (req.method === "GET" && p === "/app.js")
        return send(res, 200, bundle, "text/javascript; charset=utf-8");
      if (req.method === "GET" && (p === "/" || p === "/care.css")) {
        const html = p === "/";
        return send(
          res,
          200,
          readFileSync(
            new URL(html ? "./index.html" : "./care.css", import.meta.url),
            "utf8",
          ),
          html ? "text/html; charset=utf-8" : "text/css",
        );
      }
      if (req.method === "GET" && p.startsWith("/assets/")) {
        const f = p.slice(8);
        if (!/^[a-z0-9-]+\.svg$/.test(f))
          return send(res, 404, { error: "not found" });
        try {
          return send(
            res,
            200,
            readFileSync(src(`assets/${f}`), "utf8"),
            "image/svg+xml",
          );
        } catch {
          return send(res, 404, { error: "not found" });
        }
      }
      if (req.method === "GET" && p === "/api/elders")
        return send(
          res,
          200,
          [...elders.values()]
            .map(pub)
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
      if (req.method === "POST" && p === "/api/elders") {
        const name = String(body.name || "")
          .trim()
          .slice(0, 60);
        if (!name) return send(res, 400, { error: "name is required" });
        const id = Math.random().toString(36).slice(2, 10);
        const now = new Date().toISOString();
        const e = {
          id,
          name,
          history: [],
          status: "waiting",
          createdAt: now,
          lastCheckinAt: now,
          lastText: "",
          reasons: [],
        };
        elders.set(id, e);
        save();
        return send(res, 201, e);
      }
      if (req.method === "POST" && p === "/api/checkin") {
        const e = elders.get(String(body.elderId));
        const text = String(body.text || "")
          .trim()
          .slice(0, 500);
        if (!e) return send(res, 404, { error: "unknown elder" });
        if (!text)
          return send(res, 400, { error: "elderId and text are required" });
        const r =
          body.sos === true
            ? { status: "emergency", score: 100, reasons: ["SOS"] }
            : triage(text);
        const clearAnswer =
          /^(?:i(?:'m| am)? )?(?:ok|okay|well|warm|safe)[.! ]*$/i.test(text);
        if (
          r.status === "ok" &&
          !clearAnswer &&
          (r.score > 0 ||
            r.reasons.includes("no concern detected") ||
            /not (?!cold)|unwell|नहीं|nahi/i.test(text))
        ) {
          r.status = "needs_help";
          r.reasons = ["Please check with family"];
        }
        Object.assign(e, {
          status: r.status,
          lastCheckinAt: new Date().toISOString(),
          lastText: text,
          reasons: r.reasons,
          score: r.score,
        });
        record(e, r.status, text);
        return send(res, 200, { ...r, alerted: r.status !== "ok" });
      }
      if (req.method === "POST" && p === "/api/sweep")
        return send(res, 200, { flagged: sweep(true) });
      if (req.method === "POST" && p === "/api/reset") {
        const n = elders.size;
        elders = new Map();
        save();
        return send(res, 200, { deleted: n });
      }
      // Preview-only helper: backdate an elder's last check-in so "x min ago" looks real in screenshots.
      if (req.method === "POST" && p === "/dev/age") {
        const e = elders.get(String(body.elderId));
        if (e)
          e.lastCheckinAt = new Date(
            Date.now() - Number(body.minutes || 0) * 60000,
          ).toISOString();
        return send(res, 200, { ok: !!e });
      }
      send(res, 404, { error: "not found" });
    });
  })
  .listen(PORT, "127.0.0.1", () =>
    console.log(`Thand Watch preview on http://localhost:${PORT}`),
  );
