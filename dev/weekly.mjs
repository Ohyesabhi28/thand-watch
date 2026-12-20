const DAY = 86400000;
export const dateKey = (t) => new Date(t + 19800000).toISOString().slice(0, 10);
export const kinds = ["ok", "needs_help", "emergency", "no_response"];
export function weekly(elders, now, offset = 0, alertsOnly = false) {
  const dates = Array.from({ length: 14 }, (_, i) =>
    dateKey(now - (13 - i + 7 * offset) * DAY),
  );
  const buckets = new Map(
    dates.map((date) => [
      date,
      {
        date,
        events: [],
        counts: Object.fromEntries(kinds.map((k) => [k, 0])),
      },
    ]),
  );
  for (const elder of elders)
    for (const event of elder.history) {
      if (alertsOnly && event.kind === "ok") continue;
      const bucket = buckets.get(dateKey(Date.parse(event.at)));
      if (!bucket || !kinds.includes(event.kind)) continue;
      bucket.events.push({ ...event, name: elder.name });
      bucket.counts[event.kind]++;
    }
  const days = [...buckets.values()];
  for (const d of days) d.events.sort((a, b) => b.at.localeCompare(a.at));
  const week = days.slice(7);
  return {
    week,
    previous: days.slice(0, 7).flatMap((d) => d.events).length,
    total: week.flatMap((d) => d.events).length,
    counts: Object.fromEntries(
      kinds.map((k) => [k, week.reduce((s, d) => s + d.counts[k], 0)]),
    ),
  };
}
export function examples(now) {
  return ["Meera", "Ravi", "Asha", "Dev"].map((name, i) => ({
    name,
    id: "sample" + i,
    createdAt: new Date(now - 13 * DAY).toISOString(),
    history: [
      "00100000010000",
      "03010000200010",
      "00100100300000",
      "0-00-000010-00",
    ][i]
      .split("")
      .flatMap((c, j) =>
        c === "-"
          ? []
          : [
              {
                id: name + j,
                kind: kinds[Number(c)],
                at: new Date(
                  dateKey(now - (13 - j) * DAY) + "T03:00:00Z",
                ).toISOString(),
                message: [
                  "Feeling well",
                  "Feeling cold",
                  "Reported a fall",
                  "Missed check-in",
                ][c],
              },
            ],
      ),
  }));
}
