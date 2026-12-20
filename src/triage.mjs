// Rule-based triage for a short check-in message in Hindi (Devanagari), Hinglish or English.
// Returns { status: 'ok' | 'needs_help' | 'emergency', score: 0-100, reasons: string[] }.
// Kept as one pure function so a model-backed version (e.g. Bedrock) can replace it later.

const EMERGENCY = [
  ['gir gaya', 'a fall'], ['gir gayi', 'a fall'], ['gir pada', 'a fall'], ['gir padi', 'a fall'],
  ['fell down', 'a fall'], ['i fell', 'a fall'], ['fallen', 'a fall'], ['गिर', 'a fall'],
  ['saans nahi', 'trouble breathing'], ['saans nahin', 'trouble breathing'], ['sans nahi', 'trouble breathing'],
  ["can't breathe", 'trouble breathing'], ['cant breathe', 'trouble breathing'], ['cannot breathe', 'trouble breathing'],
  ['सांस', 'trouble breathing'], ['साँस', 'trouble breathing'],
  ['chest pain', 'chest pain'], ['seene mein dard', 'chest pain'], ['seene me dard', 'chest pain'], ['सीने', 'chest pain'],
  ['heart attack', 'possible heart attack'], ['दिल का दौरा', 'possible heart attack'],
  ['behosh', 'fainting'], ['unconscious', 'fainting'], ['faint', 'fainting'], ['बेहोश', 'fainting'],
  ['bachao', 'asking for help'], ['बचाओ', 'asking for help'], ['help me', 'asking for help'],
  ['lakwa', 'stroke signs'], ['लकवा', 'stroke signs'], ['bleeding', 'bleeding'], ['khoon', 'bleeding'], ['खून', 'bleeding'],
];

// [phrase, weight, reason]
const CONCERN = [
  ['tabiyat kharab', 40, 'feeling unwell'], ['तबीयत खराब', 40, 'feeling unwell'], ['not well', 40, 'feeling unwell'],
  ['theek nahi', 40, 'not feeling fine'], ['theek nhi', 40, 'not feeling fine'], ['thik nahi', 40, 'not feeling fine'],
  ['not fine', 40, 'not feeling fine'], ['not ok', 40, 'not feeling fine'], ['ठीक नहीं', 40, 'not feeling fine'], ['ठीक नही', 40, 'not feeling fine'],
  ['kambal nahi', 40, 'no blanket'], ['no blanket', 40, 'no blanket'], ['कंबल नहीं', 40, 'no blanket'], ['कम्बल नहीं', 40, 'no blanket'],
  ['no heater', 40, 'no heating'], ['heater nahi', 40, 'no heating'], ['हीटर नहीं', 40, 'no heating'],
  ['chakkar', 35, 'dizziness'], ['dizzy', 35, 'dizziness'], ['चक्कर', 35, 'dizziness'],
  ['kaanp', 35, 'shivering'], ['kamp', 30, 'shivering'], ['shiver', 35, 'shivering'], ['कांप', 35, 'shivering'], ['काँप', 35, 'shivering'], ['कंप', 30, 'shivering'],
  ['bukhar', 35, 'fever'], ['fever', 35, 'fever'], ['बुखार', 35, 'fever'],
  ['freez', 40, 'very cold'], ['bahut thand', 35, 'very cold'], ['bahut thandi', 35, 'very cold'], ['बहुत ठंड', 35, 'very cold'], ['बहुत ठण्ड', 35, 'very cold'],
  ['thand', 30, 'feeling cold'], ['thandi', 30, 'feeling cold'], ['cold', 30, 'feeling cold'], ['ठंड', 30, 'feeling cold'], ['ठण्ड', 30, 'feeling cold'],
  ['kamzori', 30, 'weakness'], ['weak', 30, 'weakness'], ['कमजोर', 30, 'weakness'], ['कमज़ोर', 30, 'weakness'], ['कमजोरी', 30, 'weakness'],
  ['dard', 30, 'pain'], ['pain', 30, 'pain'], ['दर्द', 30, 'pain'],
  ['khansi', 25, 'cough'], ['cough', 25, 'cough'], ['खांसी', 25, 'cough'], ['खाँसी', 25, 'cough'],
  ['bhookh', 25, 'hungry'], ['hungry', 25, 'hungry'], ['भूख', 25, 'hungry'],
  ['akela', 15, 'feeling alone'], ['alone', 15, 'feeling alone'], ['अकेला', 15, 'feeling alone'], ['अकेली', 15, 'feeling alone'],
];

const OK_WORDS = ['theek', 'thik', 'fine', 'good', 'achha', 'accha', 'badhiya', 'all well', 'ठीक', 'अच्छा', 'अच्छी', 'बढ़िया', 'बढिया'];

// "not cold" style phrases cancel the concern word that follows
const CANCEL = /(thand|thandi|cold|ठंड|ठण्ड)\s*(nahi|nahin|nhi|नहीं|नही)|not\s+cold/g;

export function triage(rawText) {
  let text = ` ${String(rawText || '').toLowerCase().replace(/[.,!?।]/g, ' ')} `;
  text = text.replace(CANCEL, ' ');
  const reasons = [];

  for (const [phrase, reason] of EMERGENCY) {
    if (text.includes(phrase)) {
      if (!reasons.includes(reason)) reasons.push(reason);
    }
  }
  if (reasons.length) return { status: 'emergency', score: 100, reasons };

  let score = 0;
  for (const [phrase, weight, reason] of CONCERN) {
    if (text.includes(phrase)) {
      score += weight;
      if (!reasons.includes(reason)) reasons.push(reason);
      text = text.split(phrase).join(' '); // do not double count overlapping phrases
    }
  }
  score = Math.min(score, 95);
  if (score >= 30) return { status: 'needs_help', score, reasons };

  const said_ok = OK_WORDS.some((w) => text.includes(w));
  return { status: 'ok', score, reasons: said_ok ? ['says they are fine'] : ['no concern detected'] };
}

// Preserve the raw classifier for scoring. Apply the same review policy on both servers.
export function assess(text, sos = false) {
  if (sos) return { status: "emergency", score: 100, reasons: ["SOS"] };
  const r = triage(text);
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
  return r;
}
