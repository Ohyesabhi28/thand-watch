import { useRef, useEffect, useState } from "react";
import { Tea } from "./Tea";

export function useVoice(setAnswer, submit) {
  const latestSubmit = useRef(submit);
  useEffect(() => {
    latestSubmit.current = submit;
  }, [submit]);
  const [handsFree, automatic] = useState(false);
  const [phase, change] = useState("idle");
  const [notice, report] = useState("");
  const session = useRef(0),
    mic = useRef(null),
    alive = useRef(true),
    timer = useRef();
  function cancel() {
    session.current++;
    clearTimeout(timer.current);
    const old = mic.current;
    mic.current = null;
    old?.abort();
    window.speechSynthesis?.cancel();
  }
  function stop(message = "") {
    cancel();
    automatic(false);
    change("idle");
    report(message);
  }
  useEffect(() => {
    alive.current = true;
    function escape(e) {
      if (e.key === "Escape") stop();
    }
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", hide);
    return () => {
      alive.current = false;
      cancel();
      document.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function listen(auto = false, retry = true) {
    stop();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return report("Voice input unavailable. Type or choose a reply.");
    automatic(auto);
    const id = session.current;
    try {
      const rec = (mic.current = new SR());
      rec.lang = "hi-IN";
      rec.interimResults = true;
      rec.continuous = false;
      let heard = false,
        finalText = "";
      function silence() {
        if (auto && retry)
          read("आपकी आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए।", true, false);
        else stop("No speech detected. Tap to retry or type below.");
      }
      change("starting");
      rec.onstart = () => {
        if (session.current === id) change("listening");
      };
      rec.onresult = (e) => {
        if (session.current !== id) return;
        const words = Array.from(e.results, (r) => r[0].transcript)
          .join(" ")
          .trim();
        finalText = Array.from(e.results).every((r) => r.isFinal) ? words : "";
        if (words) {
          heard = true;
          setAnswer(words.slice(0, 500));
        }
      };
      rec.onerror = (e) => {
        if (session.current === id && e.error === "no-speech" && !heard)
          return silence();
        if (session.current === id)
          stop(
            e.error === "not-allowed"
              ? "Microphone blocked. Allow access or type your reply."
              : "Couldn’t hear you. Try again or type below.",
          );
      };
      rec.onend = () => {
        if (session.current === id) {
          mic.current = null;
          if (!heard) return silence();
          if (auto && finalText) {
            stop();
            const command = finalText
              .toLowerCase()
              .replace(/[.!?।,]+$/u, "")
              .trim();
            if (
              /^(stop|cancel|stop listening|रुको|रुकिए|बंद करो|बस|स्टॉप|कैंसल)$/u.test(
                command,
              )
            ) {
              setAnswer("");
              return report("Stopped. This reply wasn’t saved.");
            }
            if (finalText.length > 500)
              return report("Reply too long. Review the first 500 characters.");
            latestSubmit.current(finalText);
            return;
          }
          stop(
            heard
              ? "Check your words before sending."
              : "No speech detected. Try again or type below.",
          );
        }
      };
      rec.start();
      timer.current = setTimeout(() => {
        if (id === session.current)
          stop("Microphone stopped. Review your reply.");
      }, 30000);
    } catch {
      stop("Microphone unavailable. Type your reply.");
    }
  }
  function read(text, thenListen = false, retry = true) {
    if (!alive.current || document.hidden) return;
    stop();
    automatic(thenListen);
    const id = session.current;
    const unavailable = () => {
      if (session.current === id)
        stop("Audio unavailable. Read the message and tap the mic to reply.");
    };
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "hi-IN";
      utterance.rate = 0.9;
      const hindi = speechSynthesis
        .getVoices()
        .find((v) => /^hi[-_]/i.test(v.lang));
      if (hindi) utterance.voice = hindi;
      change("loading");
      utterance.onstart = () => {
        if (id === session.current) change("speaking");
      };
      utterance.onerror = unavailable;
      utterance.onend = () => {
        if (id === session.current) {
          if (thenListen) listen(true, retry);
          else stop();
        }
      };
      speechSynthesis.speak(utterance);
      timer.current = setTimeout(unavailable, 35000);
    } catch {
      unavailable();
    }
  }
  return {
    handsFree,
    current: () => session.current,
    phase,
    notice,
    read,
    listen,
    stop,
    finish: () => mic.current?.stop(),
  };
}

export function VoicePanel({ voice, cold, prompt, sent, busy, answer, lock }) {
  const { phase, notice, read, listen, stop, finish } = voice;
  const recording = ["listening", "starting"].includes(phase);
  const active = phase !== "idle";
  const status = {
    speaking: "Speaking…",
    loading: "Preparing audio…",
    starting: "Starting microphone…",
    listening: "Listening…",
    idle: sent
      ? "Check-in saved"
      : answer
        ? "Review your reply"
        : "Tap to speak",
  }[phase];
  return (
    <section className={"question assistant " + phase}>
      <small className="kicker">Thand Watch · हिन्दी</small>
      <div className="voice-center">
        <button
          className="voice-orb"
          aria-label={
            active
              ? "Stop voice"
              : sent
                ? "Replay confirmation"
                : "Speak a reply"
          }
          disabled={busy}
          onClick={() => {
            if (active) {
              if (phase === "listening" && !voice.handsFree) finish();
              else stop();
            } else if (sent) read(prompt);
            else {
              lock();
              listen();
            }
          }}
        >
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <ellipse
                key={i}
                cx="100"
                cy="100"
                rx={71 + i * 2.6}
                ry={96 - i * 2.7}
                transform={"rotate(" + i * 17 + " 100 100)"}
                stroke="currentColor"
                fill="none"
                opacity={0.25 + i * 0.06}
              />
            ))}
          </svg>
          <span>
            {active ? (
              <i />
            ) : (
              <img
                src={"/assets/" + (sent ? "fw-volume" : "fw-mic") + ".svg"}
                width="36"
                alt=""
              />
            )}
          </span>
        </button>
        <div className="sound" aria-hidden="true">
          {Array.from({ length: 29 }, (_, i) => (
            <i
              key={i}
              style={{
                height:
                  5 +
                  Math.round(
                    (1 - Math.abs(14 - i) / 14) * (8 + ((i * 19) % 24)),
                  ),
                animationDelay: -((i * 7) % 13) / 10 + "s",
              }}
            />
          ))}
        </div>
        <strong role="status">{busy ? "Saving…" : status}</strong>
        <span lang="hi" className="voice-hindi">
          {busy
            ? "सहेज रहे हैं"
            : recording
              ? "सुन रहे हैं…"
              : active
                ? "बोल रहे हैं…"
                : sent
                  ? "जवाब दर्ज हुआ"
                  : answer
                    ? "जवाब जाँचें"
                    : "बोलकर बताएं"}
        </span>
        {answer && (
          <div className="mobile-transcript" lang="hi">
            {answer}
          </div>
        )}
        <div className="voice-actions">
          {active ? (
            <button onClick={() => stop()}>
              {voice.handsFree
                ? "Stop hands-free"
                : recording
                  ? "Stop listening"
                  : "Stop audio"}
            </button>
          ) : (
            <>
              {!sent && (
                <button
                  disabled={busy}
                  onClick={() => {
                    lock();
                    read(prompt, true);
                  }}
                >
                  Start hands-free
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  lock();
                  read(prompt);
                }}
              >
                {sent ? "Replay" : "Read aloud only"}
              </button>
            </>
          )}
        </div>
        <small role="status">
          {notice ||
            (sent
              ? "Saved on the dashboard"
              : voice.handsFree
                ? "Auto-saving spoken replies · Say “stop” or “रुको” while listening to end."
                : active
                  ? "Your reply is only saved when you send it."
                  : "Hands-free saves spoken replies automatically. Tap the mic to review first.")}
        </small>
      </div>
      <Tea cold={cold} />
    </section>
  );
}
