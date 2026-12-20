import test from "node:test";
import assert from "node:assert/strict";
import { weekly } from "./weekly.mjs";
test("IST midnight separates days and weeks, including repeat replies and resolved alerts", () => {
  const now = Date.parse("2026-01-01T04:00Z");
  const family = [
    {
      history: [
        { at: "2025-12-31T18:29Z", kind: "no_response" },
        { at: "2025-12-31T18:30Z", kind: "emergency", state: "resolved" },
        { at: "2026-01-01T01:30Z", kind: "ok" },
        { at: "2025-12-25T01:30Z", kind: "needs_help" },
      ],
    },
  ];
  const result = weekly(family, now);
  assert.equal(result.week[6].date, "2026-01-01");
  assert.equal(result.week[6].events.length, 2);
  assert.equal(result.week[5].counts.no_response, 1);
  assert.equal(result.previous, 1);
  assert.equal(weekly(family, now, 1).total, 1);
  assert.equal(weekly(family, now, 0, true).total, 2);
  assert.equal(weekly([], now).total, 0);
});
