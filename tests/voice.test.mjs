// Checks the page's voice (js/voice.js) with a stand-in speech engine, and holds the
// catalog to the measurement in tools/voice-check/windows-voices.json.
// Run: node --test "<site>/tests/*.test.mjs"
// Nothing is played: no test calls a real speech engine.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PHRASES } from "../js/phrases.js";
import { Study } from "../js/study.js";
import { Voice } from "../js/voice.js";
import { VoiceCheck } from "../tools/voice-check/check.mjs";
import { RomajiKana } from "../tools/voice-check/romaji-kana.mjs";
import { StubSynth, StubUtterance } from "./stub_speech.mjs";

// Short waits, so a test of "the engine never answers" takes a moment, not seconds.
const WAITS = {
  voicesMs: 200,
  startMs: 60,
  onlineStartMs: 120,
};

/**
 * Checks for the voice and for the measured readings.
 */
class VoiceTest {
  /**
   * Make a voice over a stand-in engine.
   *
   * :param synth: The stand-in engine.
   * :return: The voice.
   */
  static voice(synth) {
    return new Voice(synth, StubUtterance, WAITS);
  }

  /**
   * Without an engine the voice refuses with its reason and throws nothing.
   */
  static async testNoEngine() {
    assert.deepEqual(await new Voice(null, null).speak("すみません"), {
      ok: false,
      reason: Voice.NO_ENGINE,
    });
    // An engine without the utterance class cannot read either.
    assert.deepEqual(await new Voice(new StubSynth([StubSynth.AYUMI]), null).speak("すみません"), {
      ok: false,
      reason: Voice.NO_ENGINE,
    });
    assert.deepEqual(new Voice(null, null).listVoices(), []);
  }

  /**
   * The voice picked is Japanese, on the device before online, and the default first.
   */
  static async testPick() {
    assert.equal(Voice.pick([]), null);
    assert.equal(Voice.pick([StubSynth.ENGLISH]), null);
    assert.equal(Voice.pick([StubSynth.ENGLISH, StubSynth.HARUKA, StubSynth.AYUMI]), StubSynth.AYUMI);
    assert.equal(Voice.pick([StubSynth.ONLINE, StubSynth.HARUKA]), StubSynth.HARUKA);
    // An online voice is used only when the device has no Japanese voice of its own,
    // and "ja_JP" is read as Japanese.
    assert.equal(Voice.pick([StubSynth.ENGLISH, StubSynth.ONLINE]), StubSynth.ONLINE);
    // Among equals, the first listed wins.
    const first = {name: "A", lang: "ja-JP", localService: true, default: false};
    const second = {name: "B", lang: "ja-JP", localService: true, default: false};
    assert.equal(Voice.pick([first, second]), first);
    // A voice with no language is not Japanese.
    assert.equal(Voice.isJapanese({name: "No language"}), false);
    assert.equal(Voice.isJapanese(null), false);
    assert.equal(Voice.isJapanese({lang: "JA"}), true);
  }

  /**
   * The engine gets the text, the language, the voice and the speed, and speak() is
   * called before the page's own call returns: some phones play only inside a tap.
   */
  static async testHandsOverTheText() {
    const synth = new StubSynth([StubSynth.ENGLISH, StubSynth.AYUMI]);
    const voice = VoiceTest.voice(synth);
    const pending = voice.speak("すみません");
    assert.equal(synth.spoken.length, 1, "speak() was not called before the page's call returned.");
    const result = await pending;
    assert.equal(result.ok, true);
    assert.equal(result.voice, StubSynth.AYUMI.name);
    assert.equal(result.speed, "normal");
    const utterance = synth.last();
    assert.equal(utterance.text, "すみません");
    assert.equal(utterance.lang, "ja-JP");
    assert.equal(utterance.voice, StubSynth.AYUMI);
    assert.equal(utterance.rate, 1);
    assert.equal(voice.current, utterance);
    // The end is reported once the engine says so.
    let finished = false;
    result.finished.then(() => {
      finished = true;
    });
    await VoiceTest.tick();
    assert.equal(finished, false);
    synth.finish();
    await result.finished;
    assert.equal(voice.current, null);
    // Slow reading is a lower rate, nothing else.
    const slow = await voice.speak("袋は要りません", {slow: true});
    assert.equal(slow.speed, "slow");
    assert.equal(synth.last().rate, 0.7);
    assert.equal(synth.last().text, "袋は要りません");
  }

  /**
   * With no Japanese voice the voice refuses and hands nothing to the engine: another
   * language's voice would read Japanese text as noise.
   */
  static async testNoJapaneseVoice() {
    const english = new StubSynth([StubSynth.ENGLISH]);
    assert.deepEqual(await VoiceTest.voice(english).speak("すみません"), {
      ok: false,
      reason: Voice.NO_JAPANESE_VOICE,
    });
    assert.equal(english.spoken.length, 0);
    // No voices at all: it waits for the list, then refuses the same way.
    const none = new StubSynth([]);
    const began = Date.now();
    assert.deepEqual(await VoiceTest.voice(none).speak("すみません"), {
      ok: false,
      reason: Voice.NO_JAPANESE_VOICE,
    });
    assert.ok(Date.now() - began >= WAITS.voicesMs - 20, "The voice did not wait for the list of voices.");
    assert.equal(none.spoken.length, 0);
  }

  /**
   * A browser that is still loading its voices gets a short wait, and then plays.
   */
  static async testVoicesThatLoadLate() {
    // The constructor asks once, and speak() once more, before the list arrives.
    const synth = new StubSynth([StubSynth.AYUMI], "play", 3);
    const result = await VoiceTest.voice(synth).speak("すみません");
    assert.equal(result.ok, true);
    assert.equal(synth.last().voice, StubSynth.AYUMI);
  }

  /**
   * Each thing the engine can report instead of a start has its own reason.
   */
  static async testReasons() {
    const cases = [
      ["not-allowed", Voice.BLOCKED],
      ["canceled", Voice.REPLACED],
      ["interrupted", Voice.REPLACED],
      ["language-unavailable", Voice.NO_JAPANESE_VOICE],
      ["voice-unavailable", Voice.NO_JAPANESE_VOICE],
      ["network", Voice.OFFLINE],
      ["synthesis-failed", Voice.FAILED],
      ["audio-busy", Voice.FAILED],
      ["throw", Voice.FAILED],
    ];
    for (const [behaviour, reason] of cases) {
      const synth = new StubSynth([StubSynth.AYUMI], behaviour);
      const voice = VoiceTest.voice(synth);
      assert.deepEqual(await voice.speak("すみません"), {
        ok: false,
        reason: reason,
      }, `The engine reported ${behaviour}.`);
      assert.equal(voice.current, null, `The utterance was kept after ${behaviour}.`);
    }
    // Every reason is a full sentence the visitor can act on, and they all differ.
    const reasons = [Voice.NO_ENGINE, Voice.NO_JAPANESE_VOICE, Voice.BLOCKED, Voice.NOT_STARTED, Voice.REPLACED, Voice.OFFLINE, Voice.FAILED];
    assert.equal(new Set(reasons).size, reasons.length);
    for (const reason of reasons) {
      assert.match(reason, /^[A-Z].*\.$/);
    }
  }

  /**
   * An engine that reports nothing: the voice gives up after the wait, takes the
   * utterance back so it cannot start later unannounced, and says to press Listen.
   */
  static async testEngineThatSaysNothing() {
    const synth = new StubSynth([StubSynth.AYUMI], "silent");
    const voice = VoiceTest.voice(synth);
    const began = Date.now();
    const result = await voice.speak("すみません");
    assert.deepEqual(result, {
      ok: false,
      reason: Voice.NOT_STARTED,
    });
    assert.ok(Date.now() - began >= WAITS.startMs - 20);
    assert.equal(synth.spoken.length, 1);
    assert.equal(synth.cancelled, 1);
    assert.equal(voice.current, null);
    // An online voice gets a longer wait before the voice gives up.
    const online = new StubSynth([StubSynth.ONLINE], "silent");
    const slowStart = Date.now();
    assert.equal((await VoiceTest.voice(online).speak("すみません")).reason, Voice.NOT_STARTED);
    assert.ok(Date.now() - slowStart >= WAITS.onlineStartMs - 20);
  }

  /**
   * An engine that reports only the end still read the text.
   */
  static async testEngineThatReportsOnlyTheEnd() {
    const synth = new StubSynth([StubSynth.AYUMI], "end-only");
    const voice = VoiceTest.voice(synth);
    const result = await voice.speak("すみません");
    assert.equal(result.ok, true);
    await result.finished;
    assert.equal(voice.current, null);
  }

  /**
   * A new phrase stops the one that is playing: the newest request wins, and the first
   * one's end is still reported.
   */
  static async testNewPhraseStopsTheOld() {
    const synth = new StubSynth([StubSynth.AYUMI]);
    const voice = VoiceTest.voice(synth);
    const first = await voice.speak("おはようございます");
    assert.equal(first.ok, true);
    const second = await voice.speak("すみません");
    assert.equal(second.ok, true);
    assert.equal(synth.cancelled, 1);
    await first.finished;
    assert.equal(voice.current, synth.last());
    assert.equal(synth.last().text, "すみません");
    synth.finish();
    await second.finished;
    assert.equal(voice.current, null);
    // With nothing playing, nothing is cancelled.
    await voice.speak("こんにちは");
    assert.equal(synth.cancelled, 1);
  }

  /**
   * A second press before the first phrase starts: the first is reported as replaced,
   * not as a failure, even when the engine says nothing about it, and the second plays.
   */
  static async testReplacedBeforeItStarts() {
    const synth = new StubSynth([StubSynth.AYUMI], "silent");
    const voice = VoiceTest.voice(synth);
    const first = voice.speak("おはようございます");
    synth.behaviour = "play";
    const second = await voice.speak("すみません");
    assert.equal(second.ok, true);
    assert.deepEqual(await first, {
      ok: false,
      reason: Voice.REPLACED,
    });
    // The first one's wait ended without stopping the phrase that is playing.
    assert.equal(synth.cancelled, 0);
    assert.equal(voice.current, synth.last());
    assert.equal(synth.speaking, true);
  }

  /**
   * An engine that reads without reporting the start is left to finish: the wait for a
   * start does not cut off a phrase that is being read.
   */
  static async testReadsWithoutReportingTheStart() {
    const synth = new StubSynth([StubSynth.AYUMI], "reads-unreported");
    const voice = VoiceTest.voice(synth);
    const began = Date.now();
    const result = await voice.speak("この電車は東京に行きますか", {slow: true});
    assert.equal(result.ok, true);
    assert.equal(result.speed, "slow");
    assert.ok(Date.now() - began >= WAITS.startMs - 20);
    assert.equal(synth.cancelled, 0);
    assert.equal(voice.current, synth.last());
    synth.finish();
    await result.finished;
    assert.equal(voice.current, null);
  }

  /**
   * An engine that never reports the end: once it says it is no longer reading, the
   * phrase is over.
   */
  static async testEndThatIsNeverReported() {
    const synth = new StubSynth([StubSynth.AYUMI]);
    const voice = VoiceTest.voice(synth);
    const result = await voice.speak("すみません");
    assert.equal(result.ok, true);
    synth.speaking = false;
    synth.playing = null;
    const noticed = await Promise.race([result.finished.then(() => true), VoiceTest.after(Voice.WATCH_MS * 4).then(() => false)]);
    assert.equal(noticed, true, "The phrase was never reported as over.");
    assert.equal(voice.current, null);
  }

  /**
   * A browser that cannot make the utterance: a reason comes back, and nothing is thrown.
   */
  static async testUtteranceThatCannotBeMade() {
    const synth = new StubSynth([StubSynth.AYUMI]);
    const voice = new Voice(synth, VoiceTest.BrokenUtterance, WAITS);
    assert.deepEqual(await voice.speak("すみません"), {
      ok: false,
      reason: Voice.FAILED,
    });
    assert.equal(synth.spoken.length, 0);
  }

  /** An utterance class that throws, as a broken browser might. */
  static BrokenUtterance = class {
    constructor() {
      throw new Error("No utterance.");
    }
  };

  /**
   * Wait.
   *
   * :param ms: How long, in milliseconds.
   */
  static after(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  /**
   * Let the promises that are ready run.
   */
  static tick() {
    return new Promise((resolve) => {
      setImmediate(resolve);
    });
  }

  /**
   * The romaji turns into the katakana a voice reads sound by sound.
   */
  static async testRomajiToKatakana() {
    const cases = [
      ["sumimasen", "スミマセン"],
      ["konnichiwa", "コンニチワ"],
      ["kippu o ichimai kudasai", "キップ オ イチマイ クダサイ"],
      ["kono densha wa toukyou ni ikimasu ka", "コノ デンシャ ワ トウキョウ ニ イキマス カ"],
      ["chekkuin o onegaishimasu", "チェックイン オ オネガイシマス"],
      ["waifai no pasuwaado wa nan desu ka", "ワイファイ ノ パスワアド ワ ナン デス カ"],
      ["kyuukyuusha o yonde kudasai", "キュウキュウシャ オ ヨンデ クダサイ"],
      ["byouin wa doko desu ka", "ビョウイン ワ ドコ デス カ"],
      ["motto ookii no wa arimasu ka", "モット オオキイ ノ ワ アリマス カ"],
      ["hajimemashite", "ハジメマシテ"],
      ["menyuu o kudasai", "メニュウ オ クダサイ"],
      ["shichaku shite mo ii desu ka", "シチャク シテ モ イイ デス カ"],
    ];
    for (const [romaji, katakana] of cases) {
      assert.equal(RomajiKana.phrase(romaji), katakana);
    }
    // Capitals and punctuation do not count, and letters that are not romaji fail loudly.
    assert.equal(RomajiKana.phrase("Sumimasen!"), "スミマセン");
    assert.throws(RomajiKana.word.bind(null, "xq"), /Cannot read/);
    // Every phrase's romaji can be read, and its sounds are the sounds of its reading:
    // long vowels, small kana and the particles written は, へ and を aside.
    for (const phrase of PHRASES) {
      const fromRomaji = VoiceTest.plainSounds(RomajiKana.phrase(phrase.romaji).replace(/ /g, ""));
      const fromReading = VoiceTest.plainSounds(VoiceTest.spokenReading(phrase));
      assert.equal(fromRomaji, fromReading, `The romaji and the reading of ${phrase.id} differ.`);
    }
  }

  /**
   * A phrase's reading as it is said, in katakana: the particles は and を are said wa
   * and o. The romaji's word breaks show where the particles are.
   *
   * :param phrase: A phrase of the catalog.
   * :return: The reading, in katakana.
   */
  static spokenReading(phrase) {
    const katakana = phrase.kana.replace(/[ぁ-ゖ]/g, VoiceTest.toKatakana);
    const words = phrase.romaji.split(" ");
    let rest = katakana;
    let out = "";
    for (const word of words) {
      const sounds = RomajiKana.word(word);
      if (word === "wa" && rest.startsWith("ハ")) {
        out += "ワ";
        rest = rest.slice(1);
      } else if (word === "o" && rest.startsWith("ヲ")) {
        out += "オ";
        rest = rest.slice(1);
      } else {
        // Take as many characters as the word has, counting a long-vowel mark as one.
        out += rest.slice(0, sounds.length);
        rest = rest.slice(sounds.length);
      }
    }
    assert.equal(rest, "", `The reading of ${phrase.id} has more characters than its romaji: ${rest}`);
    return out;
  }

  /**
   * Turn one hiragana character into katakana.
   *
   * :param char: The character.
   * :return: The katakana.
   */
  static toKatakana(char) {
    return String.fromCharCode(char.charCodeAt(0) + 0x60);
  }

  /**
   * Write katakana so that two spellings of the same sounds are equal: a long-vowel mark
   * becomes the vowel before it, and a word-final は in こんにちは is said wa.
   *
   * :param katakana: Katakana text.
   * :return: The plain form.
   */
  static plainSounds(katakana) {
    const vowelOf = {
      ア: "ア", カ: "ア", ガ: "ア", サ: "ア", ザ: "ア", タ: "ア", ダ: "ア", ナ: "ア", ハ: "ア", バ: "ア", パ: "ア", マ: "ア", ヤ: "ア", ラ: "ア", ワ: "ア", ャ: "ア", ァ: "ア",
      イ: "イ", キ: "イ", ギ: "イ", シ: "イ", ジ: "イ", チ: "イ", ニ: "イ", ヒ: "イ", ビ: "イ", ピ: "イ", ミ: "イ", リ: "イ", ィ: "イ",
      ウ: "ウ", ク: "ウ", グ: "ウ", ス: "ウ", ズ: "ウ", ツ: "ウ", ヌ: "ウ", フ: "ウ", ブ: "ウ", プ: "ウ", ム: "ウ", ユ: "ウ", ル: "ウ", ュ: "ウ",
      エ: "エ", ケ: "エ", ゲ: "エ", セ: "エ", ゼ: "エ", テ: "エ", デ: "エ", ネ: "エ", ヘ: "エ", ベ: "エ", ペ: "エ", メ: "エ", レ: "エ", ェ: "エ",
      オ: "オ", コ: "オ", ゴ: "オ", ソ: "オ", ゾ: "オ", ト: "オ", ド: "オ", ノ: "オ", ホ: "オ", ボ: "オ", ポ: "オ", モ: "オ", ヨ: "オ", ロ: "オ", ヲ: "オ", ョ: "オ",
    };
    let out = "";
    for (const char of katakana) {
      if (char === "ー") {
        const before = out[out.length - 1];
        assert.ok(vowelOf[before], `A long-vowel mark follows ${before}.`);
        out += vowelOf[before];
      } else {
        out += char;
      }
    }
    // こんにちは and こんばんは end in a は that is said wa, with no word break before it.
    return out.replace(/^(コンニチ|コンバン)ハ$/, "$1ワ");
  }

  /**
   * Each phrase's voice text was measured on real voices and reads as its romaji. The
   * stored measurement is for the catalog as it is now: a phrase cannot change, or gain
   * or lose a "say" text, without being measured again.
   */
  static async testMeasuredReadings() {
    const result = JSON.parse(await readFile(VoiceCheck.RESULT, "utf8"));
    assert.match(result.measured, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(result.voices.length >= 1, "No voice was measured.");
    assert.deepEqual(result.phrases.map(VoiceTest.idOf), PHRASES.map(VoiceTest.idOf), "The measurement is for another list of phrases. Run tools/voice-check/check.mjs.");
    const again = "Run tools/voice-check/check.mjs on Windows.";
    for (const phrase of PHRASES) {
      const measured = result.phrases.find((entry) => entry.id === phrase.id);
      assert.equal(measured.romaji, phrase.romaji, `The romaji of ${phrase.id} changed since it was measured. ${again}`);
      assert.equal(measured.reference, RomajiKana.phrase(phrase.romaji), `The reference of ${phrase.id} is out of date. ${again}`);
      assert.equal(measured.say, Study.spokenText(phrase), `The voice text of ${phrase.id} changed since it was measured. ${again}`);
      assert.equal(measured.written === undefined ? measured.say : measured.written, phrase.jp, `The written form of ${phrase.id} changed since it was measured. ${again}`);
      for (const voice of result.voices) {
        const reading = measured.readings[voice.name];
        assert.ok(reading && reading.reference && reading.say, `${voice.name} has no reading of ${phrase.id}.`);
        assert.equal(reading.say, reading.reference, `${voice.name} reads the voice text of ${phrase.id} differently from its romaji.`);
      }
    }
    // What the summary says, counted again from the stored readings.
    for (const row of VoiceCheck.summary(result)) {
      assert.equal(row.sayMatches, PHRASES.length, `${row.voice} misreads ${row.sayMisread.join(", ")}.`);
      // The reason "say" exists: every measured voice misreads these three as written.
      assert.deepEqual(row.writtenMisread, ["nanbansen", "dokoyuki", "fukuro", "betsubetsu", "okoshite", "kusuri"], `${row.voice} misreads other phrases as written than the README says.`);
    }
    // The voices a browser lists are among the measured ones, and the file names no
    // person and no folder of the PC it was made on.
    assert.ok(result.voices.some(VoiceTest.isBrowserVoice));
    assert.doesNotMatch(JSON.stringify(result), /[A-Za-z]:\\\\|\/Users\/|\/home\//);
  }

  /**
   * Give an entry's id.
   *
   * :param entry: A phrase, or a measured phrase.
   * :return: The id.
   */
  static idOf(entry) {
    return entry.id;
  }

  /**
   * Say whether a measured voice is one a browser lists.
   *
   * :param voice: A voice of the measurement.
   * :return: True for a browser voice.
   */
  static isBrowserVoice(voice) {
    return voice.source === "browser";
  }

  /**
   * A "say" text is used only where it is needed, shown nowhere, and says the same
   * words as the phrase.
   */
  static async testSayTexts() {
    const withSay = PHRASES.filter((phrase) => phrase.say !== undefined);
    assert.deepEqual(withSay.map(VoiceTest.idOf), ["nanbansen", "orimasu", "dokoyuki", "fukuro", "betsubetsu", "waifai", "okoshite", "kusuri"]);
    for (const phrase of withSay) {
      assert.notEqual(phrase.say, phrase.jp, `${phrase.id} has a "say" equal to the phrase. Remove it.`);
      assert.equal(Study.spokenText(phrase), phrase.say);
      // Nothing the tutor or the page is given holds the voice text.
      assert.ok(!JSON.stringify(Study.card(phrase)).includes(phrase.say) || phrase.say === phrase.kana, `The card of ${phrase.id} shows its voice text.`);
      assert.equal(Object.hasOwn(Study.card(phrase), "say"), false);
    }
    for (const phrase of PHRASES) {
      if (phrase.say === undefined) {
        assert.equal(Study.spokenText(phrase), phrase.jp);
      }
    }
  }
}

test("without a speech engine the voice refuses and throws nothing", VoiceTest.testNoEngine);
test("the voice picked is Japanese, on the device before online, the default first", VoiceTest.testPick);
test("the engine gets the text, the language, the voice and the speed, inside the call", VoiceTest.testHandsOverTheText);
test("with no Japanese voice nothing is handed to the engine", VoiceTest.testNoJapaneseVoice);
test("voices that load late are waited for", VoiceTest.testVoicesThatLoadLate);
test("each thing the engine reports instead of a start has its own reason", VoiceTest.testReasons);
test("an engine that reports nothing is given up on, and its utterance taken back", VoiceTest.testEngineThatSaysNothing);
test("an engine that reports only the end still read the text", VoiceTest.testEngineThatReportsOnlyTheEnd);
test("a new phrase stops the one that is playing", VoiceTest.testNewPhraseStopsTheOld);
test("a phrase replaced before it starts is not a failure", VoiceTest.testReplacedBeforeItStarts);
test("an engine that reads without reporting the start is left to finish", VoiceTest.testReadsWithoutReportingTheStart);
test("an end that is never reported is noticed", VoiceTest.testEndThatIsNeverReported);
test("an utterance that cannot be made gives a reason", VoiceTest.testUtteranceThatCannotBeMade);
test("romaji turns into the katakana a voice reads sound by sound", VoiceTest.testRomajiToKatakana);
test("every phrase's voice text was measured on real voices and reads as its romaji", VoiceTest.testMeasuredReadings);
test("a say text is used only where needed and is shown nowhere", VoiceTest.testSayTexts);
