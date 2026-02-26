// utils/attendanceParser.js - ESM module exporting the attendance parsing logic
export function extractAttendanceFromTranscript(transcript, options = {}) {
  // Parsing rules:
  // - Teacher reads roll numbers; saying "present"/"here"/"yes" RIGHT AFTER marks present.
  // - Saying "absent"/"missing"/"not present" RIGHT AFTER marks absent.
  // - Silence / no keyword after a roll number = PRESENT by default (roll-call style).
  // - Handles number words (one, two… twenty-three etc.) and digit tokens.
  // - validRolls filter is ONLY applied when the list is non-empty.
  try {
    const validRolls = new Set(
      Array.isArray(options.validRolls)
        ? options.validRolls.map((n) => parseInt(n)).filter((n) => !isNaN(n))
        : []
    );
    const text = String(transcript || "").toLowerCase();

    // Normalize punctuation → spaces
    let normalized = text
      .replace(/[.,:;!?_/\\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // ── Number word → digit substitution ─────────────────────────────────────
    const units = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
    const teens = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
    const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };

    // Two-word combos like "twenty three" → __NUM_23__
    normalized = normalized.replace(
      /\b(twenty|thirty|forty|fifty)\s+(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (_, t, u) => `__NUM_${tens[t] + units[u]}__`
    );
    // Single tens words → __NUM_20__ etc.
    normalized = normalized.replace(
      /\b(twenty|thirty|forty|fifty)\b/g,
      (_, t) => `__NUM_${tens[t]}__`
    );
    // Teen words → __NUM_xx__
    normalized = normalized.replace(
      /\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g,
      (_, t) => `__NUM_${teens[t]}__`
    );
    // Single unit words → digit character
    normalized = normalized.replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g,
      (_, u) => String(units[u])
    );
    // Restore placeholders to just their number string
    normalized = normalized.replace(/__NUM_(\d{1,2})__/g, (_, d) => d);

    // ── Tokenise ─────────────────────────────────────────────────────────────
    const rawTokens = normalized.split(/\s+/);
    const tokens = []; // { type: 'number'|'present'|'absent', value? }

    for (let i = 0; i < rawTokens.length; i++) {
      const w = rawTokens[i];
      if (!w) continue;

      // Absent markers
      if (w === "absent" || w === "missing") {
        tokens.push({ type: "absent" });
        continue;
      }
      if (w === "not" && rawTokens[i + 1] === "present") {
        tokens.push({ type: "absent" });
        i++; // skip 'present' word that belongs to 'not present'
        continue;
      }

      // Present markers
      if (w === "present" || w === "here" || w === "yes" || w === "attending") {
        tokens.push({ type: "present" });
        continue;
      }

      // Pure digit token
      if (/^\d+$/.test(w)) {
        const n = parseInt(w, 10);
        if (isNaN(n)) continue;

        // Multi-digit: keep if 10–50 range, or if in validRolls, or cued by prev word
        if (w.length > 1) {
          if (n >= 10 && n <= 50) {
            tokens.push({ type: "number", value: n });
          } else if (validRolls.size > 0 && validRolls.has(n)) {
            tokens.push({ type: "number", value: n });
          } else {
            // Split into individual digits
            for (const ch of w) {
              const d = parseInt(ch, 10);
              if (!isNaN(d)) tokens.push({ type: "number", value: d });
            }
          }
        } else {
          tokens.push({ type: "number", value: n });
        }
        continue;
      }

      // All other words (roll, number, sir, etc.) → skip
    }

    // ── Forward scan: number followed by present/absent keyword ─────────────
    // Default per roll is PRESENT (roll-call style – teacher reads & students respond).
    const attendanceMap = new Map(); // roll → { roll, status }

    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== "number") continue;

      const roll = tokens[i].value;
      if (roll === null || roll === undefined) continue;

      // Peek at next token for an explicit status keyword
      const next = tokens[i + 1];
      let status = "absent"; // default — must say "present" explicitly
      if (next) {
        if (next.type === "absent") {
          status = "absent";
          i++; // consume the status token
        } else if (next.type === "present") {
          status = "present";
          i++; // consume the status token
        }
        // If next is another number, no keyword → default present
      }

      if (!attendanceMap.has(roll)) {
        attendanceMap.set(roll, { roll, status });
      }
    }

    let attendance = Array.from(attendanceMap.values());

    // Filter to valid rolls ONLY when the list is provided and non-empty
    if (validRolls.size > 0) {
      attendance = attendance.filter((e) => validRolls.has(e.roll));
    }

    attendance.sort((a, b) => a.roll - b.roll);
    return attendance;
  } catch (e) {
    console.error("extractAttendanceFromTranscript error:", e);
    return [];
  }
}
