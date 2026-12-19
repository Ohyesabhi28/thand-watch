import { triage } from "./src/triage.mjs";
const cases = [
  ["मैं ठीक हूँ, कंबल है और चाय पी ली", "ok"],
  ["aaj bahut thand hai, chakkar aa raha hai", "needs_help"],
  ["आज बहुत ठंड है, चक्कर आ रहा है", "needs_help"],
  ["main gir gaya aur saans nahi aa rahi", "emergency"],
  ["I am fine, not cold at all", "ok"],
  ["theek nahi hoon", "needs_help"],
  ["thand nahi hai, sab accha hai", "ok"],
  ["I have no blanket and feel weak", "needs_help"],
  ["chest pain", "emergency"],
  ["hello", "ok"],
];
let bad = 0;
for (const [t, want] of cases) { const r = triage(t); const pass = r.status === want; if (!pass) bad++; console.log(pass ? "PASS" : "FAIL", want.padEnd(10), r.status.padEnd(10), r.score, JSON.stringify(r.reasons), "|", t); }
process.exit(bad ? 1 : 0);
