import { Avatar } from "./Profile";
import { useState } from "react";
import { Landscape } from "./Landscape";
import { weekly, kinds, examples, dateKey } from "./weekly.mjs";
const colors = {
  ok: "#377966",
  needs_help: "#d79040",
  emergency: "#ae4058",
  no_response: "#827397",
};
const fmt = (d, options = { day: "numeric", month: "short" }) =>
  new Date(d + "T12:00Z").toLocaleDateString("en-GB", {
    ...options,
    timeZone: "Asia/Kolkata",
  });
export function Trends({ elders, labels, stamp, edit }) {
  const [sample, show] = useState(false),
    [id, select] = useState(""),
    [offset, move] = useState(0),
    [alerts, mode] = useState(false),
    [detail, open] = useState(""),
    [filter, limit] = useState("");
  const now = Date.now();
  const people = sample ? examples(now) : elders;
  const chosen = people.find((e) => e.id === id);
  const scope = chosen ? [chosen] : people;
  const first = scope.map((e) => dateKey(Date.parse(e.createdAt))).sort()[0];
  const { week, total, counts, previous } = weekly(scope, now, offset, alerts);
  const active = kinds.filter((k) => !alerts || k !== "ok");
  const peak = Math.max(1, ...week.map((d) => d.events.length));
  const step = Math.max(1, Math.ceil(peak / 4)),
    max = step * Math.ceil(peak / step);
  const ticks = Array.from(
    { length: max / step + 1 },
    (_, i) => max - i * step,
  );
  const selected = week.find((d) => d.date === detail);
  const events = selected
    ? selected.events
    : [...week]
        .reverse()
        .flatMap((d) => d.events)
        .filter((a) => a.kind === filter);
  function clear() {
    open("");
    limit("");
  }
  function reset() {
    clear();
    move(0);
    select("");
    mode(false);
  }
  let start = 0;
  const checked = elders.filter(
    (e) => !["waiting", "no_response"].includes(e.status),
  ).length;
  return (
    <div className="family-grid">
      <section className="family-today" aria-label="Family today">
        <small className="kicker">Today’s check-ins</small>
        <h2>
          {elders.length ? (
            <>
              <b>{checked}</b> of {elders.length} checked in
            </>
          ) : (
            "Welcome to your family dashboard"
          )}
        </h2>
        {elders.length > 0 && (
          <progress
            aria-label="Daily participation"
            max={elders.length}
            value={checked}
          />
        )}
        <p>
          {elders.length
            ? "Select a name to filter the weekly charts."
            : "Add an elder or load a demo family to start tracking daily replies."}
        </p>
        <div className="family-list">
          {elders.map((e) => (
            <div className="profile-row" key={e.id}>
              <button
                className="person"
                aria-pressed={!sample && id === e.id}
                onClick={() => {
                  reset();
                  show(false);
                  select(!sample && id === e.id ? "" : e.id);
                  if (matchMedia("(max-width: 960px)").matches)
                    document
                      .querySelector(".trends")
                      .scrollIntoView({ block: "start" });
                }}
              >
                <Avatar {...e} />
                <span>
                  {e.name}
                  <small>
                    {[e.age && e.age + " yrs", e.location]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <span className={"tag " + e.status}>{labels[e.status]}</span>
              </button>
              <button
                className="edit-person"
                aria-label={"Edit profile for " + e.name}
                title="Edit profile"
                onClick={() => edit(e)}
              >
                Edit
              </button>
            </div>
          ))}
        </div>
        <Landscape />
      </section>
      <section className="trends" aria-label="Weekly trends">
        <div className="trend-head">
          <h2>Weekly trends</h2>
          <button
            className="example"
            aria-pressed={sample}
            onClick={() => {
              reset();
              show(!sample);
            }}
          >
            {sample ? "Return to family data" : "Explore sample week"}
          </button>
          <select
            aria-label="Filter trends by elder"
            value={chosen?.id || ""}
            onChange={(e) => {
              clear();
              move(0);
              select(e.target.value);
            }}
          >
            <option value="">All elders</option>
            {people.map((e) => (
              <option value={e.id} key={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <div className="date-range">
            <button
              aria-label="Previous week"
              disabled={!first || first >= week[0].date}
              onClick={() => {
                clear();
                move(offset + 1);
              }}
            >
              ‹
            </button>
            <strong>
              {fmt(week[0].date)} –{" "}
              {fmt(week[6].date, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </strong>
            <button
              aria-label="Next week"
              disabled={!offset}
              onClick={() => {
                clear();
                move(offset - 1);
              }}
            >
              ›
            </button>
          </div>
        </div>
        {sample && (
          <div className="sample-note">
            Illustrative data · Sample family only. Your records are unchanged.
          </div>
        )}
        <div className="plots">
          <div className="timeline">
            <div className="plot-head">
              <div>
                <strong>{total}</strong> {alerts ? "alerts raised" : "records"}
                <small>
                  {first && first <= dateKey(now - (13 + 7 * offset) * 86400000)
                    ? previous + " in the previous week"
                    : "No full week to compare yet"}
                </small>
              </div>
              <div className="switch">
                {["All activity", "Alerts"].map((s, i) => (
                  <button
                    key={s}
                    aria-pressed={alerts === !!i}
                    onClick={() => {
                      clear();
                      mode(!!i);
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="plot">
              {ticks.map((v) => (
                <div
                  className="rule"
                  key={v}
                  style={{ bottom: (100 * v) / max + "%" }}
                >
                  <span>{v}</span>
                </div>
              ))}
              {week.map((d) => {
                const title =
                  fmt(d.date) +
                  " · " +
                  active.map((k) => labels[k] + " " + d.counts[k]).join(", ");
                return (
                  <button
                    className="column"
                    key={d.date}
                    title={title}
                    aria-label={title}
                    aria-pressed={detail === d.date}
                    onClick={() => {
                      limit("");
                      open(detail === d.date ? "" : d.date);
                    }}
                  >
                    <span className="bar-stack">
                      <b>{d.events.length || "–"}</b>
                      {active.map((k) => (
                        <i
                          key={k}
                          style={{
                            background: colors[k],
                            height: (d.counts[k] * 100) / max + "%",
                          }}
                        />
                      ))}
                    </span>
                    <span className="weekday">
                      {fmt(d.date, { weekday: "short" })}
                      <small>{d.date.slice(-2)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="breakdown">
            <h3>{alerts ? "Alert types" : "Weekly breakdown"}</h3>
            <div className="ring-chart">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#ede7df"
                  strokeWidth="15"
                />
                {total > 0 &&
                  active.map((k) => {
                    const pct = (counts[k] * 100) / total,
                      pos = start;
                    start += pct;
                    return (
                      <circle
                        key={k}
                        cx="60"
                        cy="60"
                        r="50"
                        pathLength="100"
                        fill="none"
                        stroke={colors[k]}
                        strokeWidth="15"
                        strokeDasharray={pct + " " + (100 - pct)}
                        strokeDashoffset={-pos}
                        opacity={filter && filter !== k ? 0.24 : 1}
                        transform="rotate(-90 60 60)"
                      />
                    );
                  })}
              </svg>
              <div>
                <strong>{filter ? counts[filter] : total}</strong>
                <small>{filter ? labels[filter] : "Total"}</small>
              </div>
            </div>
            <div className="legend">
              {active.map((k) => (
                <button
                  key={k}
                  aria-pressed={filter === k}
                  onClick={() => {
                    open("");
                    limit(filter === k ? "" : k);
                  }}
                >
                  <i style={{ background: colors[k] }} />
                  {labels[k]}
                  <b>{counts[k]}</b>
                </button>
              ))}
            </div>
          </div>
        </div>
        <small className="hint">
          {total
            ? "Select a day or category to inspect records."
            : "No records in this range."}{" "}
          Each reply and missed check-in counts separately. IST.
        </small>
        {(selected || filter) && (
          <div className="drill enter" aria-live="polite">
            <div className="plot-head">
              <h3>
                {selected ? fmt(detail) : labels[filter]} · {events.length}{" "}
                records
              </h3>
              <button onClick={clear}>Close</button>
            </div>
            {events.map((a) => (
              <div className="event" key={a.id}>
                <b>{a.name}</b>
                <span className={"tag " + a.kind}>{labels[a.kind]}</span>
                <span>{a.message}</span>
                <small>
                  {stamp(a.at)} {a.state && " · " + a.state}
                </small>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
