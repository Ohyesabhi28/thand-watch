import { Session, headers, logout } from "./Session";
import { Profile } from "./Profile";
import { Forecast } from "./Forecast";
import { useVoice, VoicePanel } from "./Voice";
import { Trends } from "./Trends";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Landscape } from "./Landscape";
import { locations } from "./care";
const labels = {
  ok: "OK",
  waiting: "Waiting",
  no_response: "No response",
  needs_help: "Needs help",
  emergency: "Emergency",
};
const replies = [
  [
    "ठीक हूँ",
    "I’m fine",
    "मैं ठीक हूँ, कंबल है और चाय पी ली",
    "ok",
    "Checked in for today. No new alert.",
  ],
  [
    "ठंड + चक्कर",
    "Cold and dizzy",
    "आज बहुत ठंड है, चक्कर आ रहा है",
    "needs_help",
    "Family review requested for dizziness and cold.",
  ],
  [
    "गिर गया",
    "I fell",
    "मैं गिर गया",
    "emergency",
    "An urgent alert appears at the top of the family dashboard.",
  ],
];
const day = (t) => new Date(t + 19800000).toISOString().slice(0, 10);
const stamp = (t) =>
  new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
async function api(path, body) {
  const auth = await headers();
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { ...auth, "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store", headers: auth },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Please retry");
  return data;
}
function Choices({ value, choose }) {
  return (
    <div className="chips">
      {replies.map(([hi, en, text]) => (
        <button
          key={en}
          className="chip"
          aria-pressed={text === value}
          onClick={() => choose(text)}
        >
          <b lang="hi">{hi}</b>
          <small>{en}</small>
        </button>
      ))}
    </div>
  );
}
function Welcome({ add, demo }) {
  const [answer, set] = useState(replies[0][2]);
  const [, , text, status, line] = replies.find((r) => r[2] === answer);
  return (
    <>
      <section className="first-use">
        <div>
          <small className="kicker">Daily check-in</small>
          <h1>
            A little warmth,
            <br />
            every day.
          </h1>
          <p>
            Ask how someone is feeling in Hindi, read their reply and see who
            needs a call.
          </p>
          <div className="actions">
            <button className="primary" onClick={add}>
              Add an elder
            </button>
            <button onClick={demo}>Try a demo family</button>
          </div>
        </div>
        <Landscape />
      </section>
      <section className="sample">
        <div className="sample-head">
          <h2>Try a check-in</h2>
          <small>Preview only · Nothing is saved</small>
        </div>
        <div className="split">
          <div>
            <small className="kicker">Choose a reply</small>
            <Choices value={answer} choose={set} />
          </div>
          <div className="preview" aria-live="polite">
            <small className="kicker">Family view</small>
            <div key={status} className="enter">
              <strong className={"tag " + status}>{labels[status]}</strong>{" "}
              <b lang="hi">{text}</b>
              <p>{line}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
function useWeather(city) {
  const [expanded, expand] = useState(false);
  const [data, set] = useState(null),
    [retry, again] = useState(0);
  useEffect(() => {
    if (!locations[city]) return;
    let controller;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const [lat, lon] = locations[city];
      try {
        const res = await fetch(
          "https://api.open-meteo.com/v1/forecast?latitude=" +
            lat +
            "&longitude=" +
            lon +
            "&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=temperature_2m_min&timezone=Asia%2FKolkata&forecast_days=1",
          { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) },
        );
        const { current, daily } = await res.json();
        const values = [
          current.temperature_2m,
          current.apparent_temperature,
          daily.temperature_2m_min[0],
        ];
        if (!res.ok || !values.every(Number.isFinite)) throw Error();
        if (!signal.aborted)
          set({
            city,
            values: values.map(Math.round),
            code: current.weather_code,
            night: current.is_day === 0,
            cold: Math.min(...values) <= 10,
          });
      } catch {
        if (!signal.aborted) set({ city, error: true });
      }
    }
    load();
    const timer = setInterval(load, 900000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [city, retry]);
  const w = data?.city === city ? data : null;
  return [
    w?.cold,
    <div
      className={
        "weather landscape" +
        (w?.cold ? " cold" : "") +
        (w?.values ? " loaded" : "")
      }
      role="status"
    >
      {!city ? (
        "Choose a city for a weather-aware question."
      ) : !w ? (
        "Checking weather…"
      ) : w.error ? (
        <>
          Weather unavailable. You can still check in.{" "}
          <button
            onClick={() => {
              set(null);
              again(retry + 1);
            }}
          >
            Retry
          </button>
        </>
      ) : (
        <>
          <button
            className="forecast-toggle"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            <strong>
              {w.values[0]}°C · {city}
            </strong>
            <span>
              Feels like {w.values[1]}° {expanded ? "⌃" : "⌄"}
            </span>
          </button>
          <Forecast w={w} city={city} />
        </>
      )}
    </div>,
  ];
}
function Checkin({ elder, elders, select, go, run, busy }) {
  const [city, change] = useState(
    localStorage.getItem("city-" + elder.id) ||
      (Object.hasOwn(locations, elder.location) ? elder.location : ""),
  );
  const [cold, weather] = useWeather(city);
  const [answer, set] = useState(""),
    [turns, update] = useState([]),
    [sent, done] = useState(""),
    [locked, freeze] = useState("");
  const voice = useVoice(set, (text) => send(false, text));
  const log = useRef(null);
  const greeting = cold
    ? "आज ठंड है। क्या आप गर्म हैं और आपके पास कंबल है?"
    : "नमस्ते! आज आप कैसे हैं? क्या आपको ठंड लग रही है?";
  const prompt = locked || greeting;
  const follow = turns.length > 0 && !sent;
  function lock() {
    freeze(prompt);
  }
  function edit(text) {
    voice.stop();
    freeze(text || turns.length ? prompt : "");
    set(text);
  }
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);
  function send(sos, spoken) {
    voice.stop();
    const session = voice.current();
    run(async () => {
      const text = sos ? "SOS" : spoken || answer.trim();
      const r = await api("checkin", { elderId: elder.id, text, sos });
      const more = !follow && r.status === "needs_help";
      const next = more
        ? r.reasons.includes("dizziness")
          ? "आपने चक्कर आने की बात कही। क्या अभी कोई आपके पास है?"
          : /cold|blanket|ठंड|कंबल|thand/i.test(text)
            ? "समझ गई। क्या आपको कंबल या गर्म कपड़ों की ज़रूरत है?"
            : "क्या आप ठीक हैं या किसी की मदद चाहिए?"
        : r.status === "emergency"
          ? "अलर्ट दर्ज हुआ। किसी को कॉल नहीं किया गया।"
          : r.status === "needs_help"
            ? "आपकी बात दर्ज हो गई है। परिवार के डैशबोर्ड पर अलर्ट दिखेगा।"
            : "धन्यवाद। आपका जवाब दर्ज हुआ। अपना ख्याल रखिए।";
      update((t) => [...t, { prompt, text, notification: r.notification }]);
      set("");
      freeze(next);
      if (!more) done(r.status);
      if (session === voice.current()) voice.read(next, more && !!spoken);
      window.scrollTo(0, 0);
    });
  }
  return (
    <>
      <div className="chat-head">
        <div className="daily-title">
          <h1>Daily check-in</h1>
          <p>
            A quick check-in for {elder.name}. Speak in Hindi or type a reply.
          </p>
        </div>
        <div className="care-controls">
          <select
            aria-label="Elder"
            value={elder.id}
            disabled={busy}
            onChange={(e) => select(e.target.value)}
          >
            {elders.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select
            aria-label="City"
            value={city}
            disabled={busy}
            onChange={(e) => {
              change(e.target.value);
              localStorage.setItem("city-" + elder.id, e.target.value);
              if (!turns.length && !answer) {
                voice.stop();
                freeze("");
              }
            }}
          >
            <option value="">Choose city</option>
            {Object.keys(locations).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {!sent && (
            <button className="sos" disabled={busy} onClick={() => send(true)}>
              SOS <span className="sos-hi">· मदद चाहिए</span>{" "}
              <span className="local-only">Demo only</span>
            </button>
          )}
        </div>
      </div>

      <div className="split conversation">
        {weather}
        <VoicePanel {...{ voice, cold, prompt, sent, busy, answer, lock }} />
        <section className="response thread">
          <div
            className="log"
            role="log"
            aria-label="Current conversation"
            ref={log}
          >
            {turns.map(({ prompt, text, notification }, i) => (
              <div key={i}>
                <small>Thand Watch</small>
                <div className="bubble" lang="hi">
                  {prompt}
                </div>
                <small className="your-name">{elder.name}</small>
                <div className="bubble mine" lang="hi">
                  {text}
                </div>
                {__HOSTED__ && notification !== "not_needed" && (
                  <small role="status">
                    {notification === "submitted"
                      ? "Alert submitted. Email delivery is unconfirmed."
                      : notification === "failed"
                        ? "Alert saved. Notification submission failed."
                        : notification === "not_configured"
                          ? "Alert saved. Notifications are not configured."
                          : "Notification status unknown."}
                  </small>
                )}
              </div>
            ))}
            <small>Thand Watch</small>
            <div key={prompt} className="bubble latest enter" lang="hi">
              {prompt}
            </div>
            {follow && (
              <small className="follow">
                Saved for family review. You can add more detail.
              </small>
            )}
          </div>
          {sent ? (
            <div id="sentBlock" className="enter">
              <strong className={"tag " + sent}>{labels[sent]}</strong>
              <p>
                {__HOSTED__
                  ? "Saved on the family dashboard. No phone call was placed."
                  : "Saved on the local dashboard. No calls or messages were sent."}{" "}
                Earlier alerts stay open for review.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  id="toDash"
                  onClick={() => go(true)}
                >
                  View family dashboard
                </button>
                <button
                  onClick={() => {
                    voice.stop();
                    update([]);
                    freeze("");
                    done("");
                  }}
                >
                  Another check-in
                </button>
              </div>
            </div>
          ) : (
            <fieldset disabled={busy} className="composer">
              {!follow && <Choices value={answer} choose={edit} />}
              <label htmlFor="text">
                {voice.phase === "listening" ? "Live transcript" : "Your reply"}
              </label>
              <textarea
                id="text"
                lang="hi"
                maxLength={500}
                placeholder="यहाँ बोलिए / लिखकर बताएं…"
                value={answer}
                onChange={(e) => edit(e.target.value)}
              />
              <button
                id="send"
                className={"send " + (answer.trim() ? "primary ready" : "")}
                disabled={
                  busy ||
                  !answer.trim() ||
                  voice.phase === "listening" ||
                  voice.phase === "starting"
                }
                onClick={() => send(false)}
              >
                {busy ? "Saving…" : follow ? "Send update" : "Send check-in"} →
              </button>
            </fieldset>
          )}
        </section>
      </div>
      <small className="demo-warning">
        {__HOSTED__
          ? "Family demo · SOS can notify configured subscribers. It does not call emergency services."
          : "Local demo · SOS records an alert on the dashboard. It does not call or message anyone."}
      </small>
      <section className="recent">
        <h2>{elder.name} · Latest check-in</h2>
        <p>
          {elder.history[0]
            ? stamp(elder.history[0].at) + " · " + elder.history[0].message
            : "No check-ins yet"}
        </p>
        <button onClick={() => go(true)}>
          View history · {elder.alerts.length} open alerts
        </button>
      </section>
    </>
  );
}
function History({ elder: e }) {
  const dates = Array.from({ length: 14 }, (_, i) =>
    day(Date.now() - (13 - i) * 86400000),
  );
  const events = dates.map((d) =>
    e.history.filter((a) => day(Date.parse(a.at)) === d),
  );
  const count = (week) =>
    week.filter((list) => list.some((a) => a.kind !== "no_response")).length;
  return (
    <details>
      <summary>
        {e.name} · {count(events.slice(7))}/7 days{" "}
        {day(Date.parse(e.createdAt)) <= dates[0] &&
          " · Previous week " + count(events.slice(0, 7)) + "/7"}
        <div className="week">
          {events.slice(7).map((list, i) => {
            const kind = ["emergency", "needs_help", "no_response", "ok"].find(
              (k) => list.some((a) => a.kind === k),
            );
            return (
              <span key={i} className={kind} title={dates[i + 7]}>
                {dates[i + 7].slice(-2)}
                <b>{labels[kind] || "–"}</b>
              </span>
            );
          })}
        </div>
      </summary>
      {e.history.length ? (
        e.history.map((a) => (
          <p key={a.id}>
            {stamp(a.at)} · {labels[a.kind]} · {a.message}
            {a.state && " · " + a.state}
            {a.resolvedAt && " " + stamp(a.resolvedAt)}
          </p>
        ))
      ) : (
        <p>No history yet.</p>
      )}
    </details>
  );
}
function Dashboard({ elders, run, demo, add, focus, busy, refresh }) {
  const [expanded, toggleAlerts] = useState(false);
  const [editing, edit] = useState(null);
  const [name, set] = useState("");
  const [managing, manage] = useState(focus);
  const alerts = elders
    .flatMap((e) => e.alerts.map((a) => ({ e, a })))
    .sort(
      (x, y) =>
        Number(y.a.kind === "emergency") - Number(x.a.kind === "emergency") ||
        y.a.at.localeCompare(x.a.at),
    );
  return (
    <>
      <div className="family-page">
        {editing && (
          <Profile
            elder={editing}
            close={() => edit(null)}
            save={async (data) => {
              await api("profile", data);
              await refresh();
            }}
          />
        )}
        <div className="dash-title">
          <div className="daily-title">
            <h1>Family dashboard</h1>
            <p>Daily replies and alerts · {stamp(Date.now())} IST</p>
          </div>
          <div className="dash-links">
            <button
              className="primary"
              onClick={() => {
                if (managing && elders.length) {
                  manage(false);
                  return;
                }
                manage(true);
                requestAnimationFrame(() => {
                  const field = document.getElementById("elderName");
                  field.scrollIntoView({ block: "center" });
                  field.focus();
                });
              }}
            >
              {managing && elders.length ? "Close form" : "+ Add elder"}
            </button>
            {!!alerts.length && (
              <button
                className="alert-link"
                onClick={() =>
                  document.getElementById("alerts").scrollIntoView()
                }
              >
                {alerts.length} open {alerts.length === 1 ? "alert" : "alerts"}
                {alerts.some((x) => x.a.kind === "emergency")
                  ? " · Urgent"
                  : ""}{" "}
                ↓
              </button>
            )}
          </div>
        </div>
        <section className="manage" hidden={!managing && elders.length > 0}>
          {" "}
          <form
            className="actions"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (name.trim()) add(name.trim());
            }}
          >
            <input
              id="elderName"
              autoFocus={focus}
              placeholder="Elder name"
              aria-label="Elder name"
              required
              maxLength={60}
              value={name}
              onChange={(ev) => set(ev.target.value)}
            />
            <button disabled={busy} className="primary">
              Add elder
            </button>
            <button type="button" disabled={busy} onClick={demo}>
              Load demo family
            </button>
          </form>
        </section>
        <Trends edit={edit} elders={elders} labels={labels} stamp={stamp} />{" "}
        {!!elders.length && (
          <>
            <div className="family-lower">
              <section
                id="alerts"
                className={"recent " + (expanded ? "expanded" : "")}
              >
                {alerts.length ? (
                  <button
                    className="alert-summary"
                    aria-expanded={expanded}
                    onClick={() => toggleAlerts(!expanded)}
                  >
                    <b>
                      {alerts.length} open{" "}
                      {alerts.length === 1 ? "alert" : "alerts"}
                    </b>
                    <span>
                      {alerts[0].e.name} · {labels[alerts[0].a.kind]}
                    </span>
                    <span aria-hidden="true">{expanded ? "−" : "+"}</span>
                  </button>
                ) : (
                  <div className="alert-summary">No open alerts</div>
                )}
                <h2>
                  {alerts.length ? "Unresolved alerts" : "No unresolved alerts"}
                </h2>
                {!alerts.length && (
                  <div className="caught-up">
                    <img src="/assets/fw-check-chip.svg" width="30" alt="" />
                    <div>
                      All alerts are cleared.
                      <small>
                        {elders.filter((e) => e.status === "waiting").length
                          ? "Some replies are still pending. Check the family list above."
                          : "You can review past alerts in individual history."}
                      </small>
                    </div>
                  </div>
                )}
                {alerts.map(({ e, a }) => (
                  <article key={a.id} className={"incident " + a.kind}>
                    <div>
                      <strong>
                        {e.name} · {labels[a.kind]}
                      </strong>
                      <p>{a.message}</p>
                      {e.contacts?.map((c, i) => (
                        <a
                          key={i}
                          className="dial"
                          href={"tel:" + c.phone.replace(/[^+0-9]/g, "")}
                        >
                          {c.name}
                          {c.relationship ? " · " + c.relationship : ""} ·{" "}
                          {c.phone}
                        </a>
                      ))}
                      <small>
                        {stamp(a.at)} IST{" "}
                        {a.acknowledgedAt &&
                          " · Acknowledged " + stamp(a.acknowledgedAt)}
                      </small>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          api("respond", {
                            elderId: e.id,
                            id: a.id,
                            state:
                              a.state === "open" ? "acknowledged" : "resolved",
                          }),
                        )
                      }
                    >
                      {a.state === "open" ? "Acknowledge" : "Resolve"}
                    </button>
                  </article>
                ))}
              </section>
              <section className="recent">
                <h2>Latest replies</h2>
                {elders.map((e) => (
                  <article className={"row " + e.status} key={e.id}>
                    <strong>{e.name}</strong>
                    <span>
                      {e.lastText || "No check-in today"}
                      <small>
                        {e.lastText && stamp(e.lastCheckinAt) + " · "}
                        {e.reasons.join(", ")}
                      </small>
                    </span>
                    <span className={"tag " + e.status}>
                      {labels[e.status]}
                    </span>
                  </article>
                ))}
              </section>
            </div>
            <section className="recent family-history">
              <h2>Individual history</h2>
              <p>Select a name to see the full history.</p>
              {elders.map((e) => (
                <History key={e.id} elder={e} />
              ))}
            </section>
            <div className="actions">
              <button
                disabled={busy}
                onClick={() => run(() => api("sweep", {}))}
              >
                Run daily sweep now
              </button>
              {!__HOSTED__ && (
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm("Delete all local elders and their history?") &&
                    run(() => api("reset", {}))
                  }
                >
                  Reset demo
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
const WinterAir = (
  <div aria-hidden="true" className="winter-air">
    <div className="cabin-air">
      <span className="window-light" />
      {[0, 1, 2, 3, 4].map((i) => (
        <i
          className="chimney"
          key={i}
          style={{ animationDelay: -i * 1.2 + "s" }}
        />
      ))}
    </div>
    {Array.from({ length: 62 }, (_, i) => (
      <i
        key={i}
        className="snow-dot"
        style={{
          left: ((i * 61.8034) % 100) + "%",
          width: 1.7 + (i % 4) * 0.72 + "px",
          "--drift": (i % 2 ? 1 : -1) * (7 + (i % 17)) + "px",
          animationDuration: 7 + (i % 7) * 0.85 + "s",
          animationDelay: -((i * 3.741) % 13) + "s",
        }}
      />
    ))}
  </div>
);
function App() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const syncHeader = () => setCompact(window.scrollY > 12);
    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
    return () => window.removeEventListener("scroll", syncHeader);
  }, []);
  const [elders, load] = useState(null),
    [id, select] = useState(""),
    [dash, show] = useState(location.hash === "#dashboard"),
    [focus, focusAdd] = useState(false),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [offline, status] = useState(false),
    [version, bump] = useState(0);
  const seq = useRef(0);
  async function refresh() {
    const n = ++seq.current;
    try {
      const data = await api("elders");
      if (n === seq.current) {
        load(data);
        status(false);
      }
    } catch {
      if (n === seq.current) status(true);
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, []);
  function go(to, adding = false) {
    history.replaceState(null, "", to ? "#dashboard" : location.pathname);
    show(to);
    focusAdd(adding);
    bump((v) => v + 1);
    window.scrollTo(0, 0);
  }
  async function run(work) {
    if (busy) return;
    lock(true);
    warn("");
    try {
      await work();
      await refresh();
    } catch (err) {
      warn(err.message);
    } finally {
      lock(false);
    }
  }
  function demo() {
    run(async () => {
      for (const name of ["Kamla Devi", "Savitri Sharma", "Om Prakash"])
        if (!elders.some((e) => e.name === name)) await api("elders", { name });
      go(false);
    });
  }
  function add(name) {
    run(async () => {
      const e = await api("elders", { name });
      select(e.id);
      go(false);
    });
  }
  const elder = elders?.find((e) => e.id === id) || elders?.[0];
  return (
    <>
      <div className="nav-space">
        <header className={compact ? "winter compact" : "winter"}>
          {WinterAir}
          <div className="bar">
            <div className="brand">
              <img src="/winter-nav.png" alt="Thand Watch · ठंड वॉच" />
            </div>
            <nav aria-label="Main navigation">
              <button
                id="navCheckin"
                aria-label="Daily check-in"
                aria-pressed={!dash}
                onClick={() => go(false)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <rect x="9" y="2" width="6" height="13" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
                </svg>
                <span>
                  <span className="nav-extra">Daily </span>check-in
                </span>
              </button>
              <button
                id="navDash"
                aria-label="Family dashboard"
                aria-pressed={dash}
                onClick={() => go(true)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <circle cx="12" cy="7" r="3.5" />
                  <path d="M5.5 20v-2a6.5 5 0 0 1 13 0v2zM5 5a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M4 14q-3 1-3 5h1m18-5q3 1 3 5h-1" />
                </svg>
                <span>
                  Family<span className="nav-extra"> dashboard</span>
                </span>
              </button>
            </nav>
          </div>
        </header>
      </div>
      <main className="enter" key={version}>
        {(error || offline) && (
          <p role="alert">{error || "Offline · Retrying connection…"}</p>
        )}
        {!elders ? (
          "Loading family…"
        ) : dash ? (
          <Dashboard {...{ elders, run, demo, focus, busy, add, refresh }} />
        ) : elder ? (
          <Checkin
            key={elder.id}
            {...{ elders, elder, select, go, run, busy }}
          />
        ) : (
          <Welcome add={() => go(true, true)} demo={demo} />
        )}
      </main>
      <footer>
        <div className="bar">
          <b>Thand Watch</b>{__HOSTED__ && <button onClick={logout}>Sign out</button>}
          <span>
            {__HOSTED__
              ? "Family demo · Use fictional details only"
              : "Local preview · No calls or messages sent"}
          </span>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(__HOSTED__ ? <Session><App /></Session> : <App />);
