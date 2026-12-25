// Measures how the Japanese voices on this Windows PC read each phrase's voice text, and
// writes the result to windows-voices.json. tests/voice.test.mjs then holds the catalog
// to that file, so a phrase cannot change without being measured again.
//
// Run from the site folder, on Windows with a Japanese voice installed:
//   node tools/voice-check/check.mjs
// It plays nothing: the voices read into memory.
//
// For each phrase it asks each voice to read three texts and compares the phonemes the
// voice reports:
//   reference  katakana made from the phrase's romaji, which a voice reads sound by sound
//   say        the text the page hands to the voice (the phrase's "say", or the phrase)
//   written    the phrase as written, when "say" differs from it
// "say" must read as the reference on every voice. "written" shows why "say" exists.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PHRASES } from "../../js/phrases.js";
import { Study } from "../../js/study.js";
import { RomajiKana } from "./romaji-kana.mjs";

export class VoiceCheck {
  /** The marks a voice reports for pauses and pitch, not for sounds: "_", "+" and "'". */
  static PROSODY = [95, 43, 39];

  static HERE = path.dirname(fileURLToPath(import.meta.url));
  static RESULT = path.join(VoiceCheck.HERE, "windows-voices.json");

  /**
   * The sounds in a voice's report, as text, with the pause and pitch marks removed.
   *
   * :param ids: The phoneme ids the voice reported.
   * :return: One character per id.
   */
  static sounds(ids) {
    return ids.filter((id) => !VoiceCheck.PROSODY.includes(id)).map((id) => String.fromCharCode(id)).join("");
  }

  /** What each phrase asks the voices to read. */
  static plan() {
    return PHRASES.map((phrase) => ({
      id: phrase.id,
      romaji: phrase.romaji,
      reference: RomajiKana.phrase(phrase.romaji),
      say: Study.spokenText(phrase),
      written: phrase.jp,
    }));
  }

  /**
   * Ask the voices. Each text is read once per voice.
   *
   * :param plan: The result of plan().
   * :return: One {voice, source, readings} per voice, readings by "id:kind".
   */
  static measure(plan) {
    const texts = [];
    for (const entry of plan) {
      texts.push({ key: `${entry.id}:reference`, text: entry.reference }, { key: `${entry.id}:say`, text: entry.say });
      if (entry.written !== entry.say) {
        texts.push({ key: `${entry.id}:written`, text: entry.written });
      }
    }
    const folder = mkdtempSync(path.join(os.tmpdir(), "hitokoto-voice-"));
    try {
      const input = path.join(folder, "texts.json");
      const output = path.join(folder, "readings.json");
      writeFileSync(input, JSON.stringify(texts), "utf8");
      const run = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(VoiceCheck.HERE, "windows-voices.ps1"), "-In", input, "-Out", output], { encoding: "utf8" });
      process.stdout.write(run.stdout || "");
      if (run.status !== 0) {
        throw new Error(`windows-voices.ps1 failed:\n${run.stderr || run.error || ""}`);
      }
      return JSON.parse(readFileSync(output, "utf8"));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  /**
   * Put the plan and the voices' reports together.
   *
   * :param plan: The result of plan().
   * :param measured: The result of measure().
   * :param date: The date of the measurement, as YYYY-MM-DD.
   * :return: The content of windows-voices.json.
   */
  static report(plan, measured, date) {
    const phrases = plan.map((entry) => {
      const readings = {};
      for (const voice of measured) {
        const reading = {
          reference: VoiceCheck.sounds(voice.readings[`${entry.id}:reference`]),
          say: VoiceCheck.sounds(voice.readings[`${entry.id}:say`]),
        };
        if (entry.written !== entry.say) {
          reading.written = VoiceCheck.sounds(voice.readings[`${entry.id}:written`]);
        }
        readings[voice.voice] = reading;
      }
      const phrase = { id: entry.id, romaji: entry.romaji, reference: entry.reference, say: entry.say };
      if (entry.written !== entry.say) {
        phrase.written = entry.written;
      }
      phrase.readings = readings;
      return phrase;
    });
    return {
      about: "How the Japanese voices on one Windows PC read each phrase. reference is katakana made from the romaji, say is the text the page hands to the voice, and written is the phrase as shown when say differs from it. A reading is the sounds the voice reported, without its marks for pauses and pitch. Made by tools/voice-check/check.mjs.",
      measured: date,
      system: `Windows ${os.release()}`,
      voices: measured.map((voice) => ({ name: voice.voice, source: voice.source })),
      phrases,
    };
  }

  /**
   * Count, for each voice, the phrases whose say text and whose written form read as the
   * reference. tests/voice.test.mjs uses this on the stored file too.
   *
   * :param result: The content of windows-voices.json.
   * :return: One {voice, source, sayMatches, sayMisread, writtenMisread} per voice.
   */
  static summary(result) {
    return result.voices.map((voice) => {
      const sayMisread = [];
      const writtenMisread = [];
      for (const phrase of result.phrases) {
        const reading = phrase.readings[voice.name];
        if (reading.say !== reading.reference) {
          sayMisread.push(phrase.id);
        }
        if ((reading.written === undefined ? reading.say : reading.written) !== reading.reference) {
          writtenMisread.push(phrase.id);
        }
      }
      return { voice: voice.name, source: voice.source, sayMatches: result.phrases.length - sayMisread.length, sayMisread, writtenMisread };
    });
  }

  static main() {
    if (process.platform !== "win32") {
      console.error("This check needs Windows: it asks Windows' own speech engine how it reads each text.");
      process.exit(2);
    }
    const plan = VoiceCheck.plan();
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const result = VoiceCheck.report(plan, VoiceCheck.measure(plan), date);
    writeFileSync(VoiceCheck.RESULT, `${JSON.stringify(result, null, 1)}\n`, "utf8");
    let failed = false;
    for (const row of VoiceCheck.summary(result)) {
      console.log(`${row.voice} (${row.source}): the voice text reads as the romaji for ${row.sayMatches} of ${result.phrases.length} phrases.`);
      console.log(`  The phrase as written would be misread for: ${row.writtenMisread.join(", ") || "none"}.`);
      if (row.sayMisread.length > 0) {
        failed = true;
        console.log(`  MISREAD with the voice text: ${row.sayMisread.join(", ")}. Give these phrases a "say" text in js/phrases.js.`);
      }
    }
    console.log(`Wrote ${path.relative(process.cwd(), VoiceCheck.RESULT)}.`);
    process.exit(failed ? 1 : 0);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  VoiceCheck.main();
}
