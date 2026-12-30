// Rules of the study record, the grading and the catalog check, tested without a page.
import test from "node:test";
import assert from "node:assert/strict";
import { Study } from "../js/study.js";
import fs from "node:fs";
import { PHRASES, SITUATIONS } from "../js/phrases.js";
import { SearchCheck } from "../tools/search-check/check.mjs";

class StudyRulesTest {
  static phrase(id) {
    return PHRASES.find((entry) => entry.id === id);
  }

  static byRomaji(romaji) {
    return PHRASES.find((entry) => entry.romaji === romaji);
  }

  static testCatalogShape() {
    const ids = new Set();
    const situations = SITUATIONS.map((entry) => entry.id);
    for (const phrase of PHRASES) {
      assert.ok(!ids.has(phrase.id), `Phrase id ${phrase.id} is used twice.`);
      ids.add(phrase.id);
      assert.ok(situations.includes(phrase.situation), `${phrase.id} has an unknown situation.`);
      for (const field of ["jp", "kana", "romaji", "en", "note"]) {
        assert.ok(typeof phrase[field] === "string" && phrase[field].trim(), `${phrase.id} has no ${field}.`);
      }
      assert.match(phrase.romaji, /^[a-z' ,.?!-]+$/, `${phrase.id}: romaji is plain Hepburn letters.`);
      assert.doesNotMatch(phrase.kana, /[㐀-鿿]/, `${phrase.id}: the reading has no kanji.`);
    }
    for (const situation of situations) {
      assert.ok(PHRASES.some((phrase) => phrase.situation === situation), `${situation} has no phrase.`);
    }
  }

  /** Every phrase's own reading and own romaji must grade as correct. */
  static testOwnAnswersAreCorrect() {
    for (const phrase of PHRASES) {
      assert.equal(Study.grade(phrase, phrase.romaji), "correct", `${phrase.id} romaji`);
      assert.equal(Study.grade(phrase, phrase.kana), "correct", `${phrase.id} kana`);
      assert.equal(Study.grade(phrase, phrase.jp), "correct", `${phrase.id} jp`);
    }
  }

  static testGradingVariants() {
    const thanks = StudyRulesTest.byRomaji("arigatou gozaimasu");
    assert.ok(thanks, "The catalog has arigatou gozaimasu.");
    assert.equal(Study.grade(thanks, "Arigatou Gozaimasu!"), "correct");
    assert.equal(Study.grade(thanks, "arigatō gozaimasu"), "correct");
    assert.equal(Study.grade(thanks, "アリガトウゴザイマス"), "correct");
    assert.equal(Study.grade(thanks, "arigato gozaimasu"), "close");
    assert.equal(Study.grade(thanks, "sumimasen"), "wrong");
    assert.equal(Study.grade(thanks, ""), "wrong");
    const bill = StudyRulesTest.byRomaji("okaikei o onegaishimasu");
    assert.ok(bill, "The catalog has okaikei o onegaishimasu.");
    assert.equal(Study.grade(bill, "okaikei wo onegaisimasu"), "correct");
  }

  /** No phrase may be graded correct or close with another phrase's answer. */
  static testNoCrossAccept() {
    for (const phrase of PHRASES) {
      for (const other of PHRASES) {
        if (other.id !== phrase.id && other.romaji !== phrase.romaji) {
          assert.equal(Study.grade(phrase, other.romaji), "wrong", `${phrase.id} accepts the answer of ${other.id}.`);
        }
      }
    }
  }

  static testCatalogCheck() {
    for (const phrase of PHRASES) {
      assert.deepEqual(Study.uncheckedJapanese(`${phrase.jp} (${phrase.romaji}) ${phrase.kana}`), [], `${phrase.id} is flagged.`);
    }
    assert.deepEqual(Study.uncheckedJapanese("Plain English, no Japanese."), []);
    assert.deepEqual(Study.uncheckedJapanese("Try すしが好きです, or すしが好きです again."), ["すしが好きです"]);
    const thanks = StudyRulesTest.byRomaji("arigatou gozaimasu");
    assert.deepEqual(Study.uncheckedJapanese(`${thanks.jp} and 寿司を食べたい`), ["寿司を食べたい"]);
  }

  static testSearch() {
    const study = new Study(null);
    const found = study.findPhrases({ query: "bill" });
    assert.ok(found.ok && found.matches >= 1);
    assert.equal(found.guidance, undefined);
    const none = study.findPhrases({ query: "sushi every day" });
    assert.equal(none.matches, 0);
    assert.equal(none.guidance, Study.NO_MATCH_GUIDANCE);
    const bad = study.findPhrases({ situation: "space travel" });
    assert.equal(bad.ok, false);
    assert.equal(bad.field, "situation");
  }

  static testDeckAndQuiz() {
    const study = new Study(null);
    const id = PHRASES[0].id;
    const version = study.getState().version;
    assert.equal(study.addToDeck("no-such-id").ok, false);
    assert.equal(study.getState().version, version, "A refused save changes nothing.");
    assert.equal(study.addToDeck(id).ok, true);
    assert.equal(study.addToDeck(id).ok, false, "Saving twice is refused.");
    const card = study.startQuiz({ from: "deck" });
    assert.equal(card.ok, true);
    const graded = study.checkAnswer({ phraseId: id, answer: PHRASES[0].romaji });
    assert.equal(graded.ok, true);
    assert.equal(graded.nextStep, Study.AFTER_GRADING);
    assert.equal(study.checkAnswer({ phraseId: id, answer: PHRASES[0].romaji }).ok, false, "A card is graded once.");
  }

  static testEraseNeedsCurrentVersion() {
    const study = new Study(null);
    study.addToDeck(PHRASES[0].id);
    const current = study.getState().version;
    const stale = study.resetProgress({ expectedVersion: current - 1 });
    assert.equal(stale.ok, false);
    assert.equal(study.getState().version, current, "A stale erase changes nothing.");
    assert.equal(study.resetProgress({ expectedVersion: current }).ok, true);
    assert.equal(study.findPhrases({}).phrases.some((phrase) => phrase.inDeck), false);
  }

  /** Two tabs share one store. What one saves, the other must not write over. */
  static testOtherTabIsNotOverwritten() {
    const store = new Map();
    const storage = { getItem: (key) => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, String(value)) };
    const first = new Study(storage);
    const second = new Study(storage);
    first.addToDeck(PHRASES[0].id);
    // The browser tells the second tab; the page then calls adopt().
    second.adopt();
    second.addToDeck(PHRASES[1].id);
    const saved = JSON.parse(store.get(Study.STORAGE_KEY));
    assert.deepEqual(saved.deck, [PHRASES[0].id, PHRASES[1].id], "Both tabs' phrases are in the saved deck.");
    assert.equal(saved.version, 2);
  }

  /** A deck quiz closes when the other tab removed its phrase; an erase confirmed earlier is refused. */
  static testAdoptClosesAGoneDeckCard() {
    const store = new Map();
    const storage = { getItem: (key) => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, String(value)) };
    const first = new Study(storage);
    first.addToDeck(PHRASES[0].id);
    const second = new Study(storage);
    assert.equal(second.startQuiz({ from: "deck" }).ok, true);
    const seen = second.getState().version;
    first.removeFromDeck(PHRASES[0].id);
    second.adopt();
    assert.equal(second.getState().quiz, null, "The card's phrase is no longer in the deck.");
    const stale = second.resetProgress({ expectedVersion: seen });
    assert.equal(stale.ok, false);
    assert.equal(stale.reason, Study.CHANGED_REASON);
    // A quiz on a whole situation is not tied to the deck, so it stays.
    assert.equal(second.startQuiz({ from: "all" }).ok, true);
    first.addToDeck(PHRASES[2].id);
    second.adopt();
    assert.notEqual(second.getState().quiz, null);
  }
  /**
   * The search, typed into as a visitor does, against what travelers ask for in a public
   * phrasebook. The floor is what was measured: a change that finds fewer phrases, or shows
   * phrases for more requests the catalog cannot answer, fails here.
   */
  static testSearchAgainstTravelerNeeds() {
    const { rows, ...measured } = SearchCheck.measure();
    assert.equal(measured.needs, 248);
    assert.equal(measured.answerable, 131);
    assert.ok(measured.found >= 130, `The search found ${measured.found} of 131 answerable needs. Missed: ${measured.missed.join(" | ")}`);
    assert.ok(measured.foundFirst >= 126, `The right phrase came first for ${measured.foundFirst} of 131.`);
    assert.ok(measured.somethingShown <= 19, `Phrases were shown for ${measured.somethingShown} of 117 needs the catalog has no phrase for.`);
    // Every answer in the list is a phrase of this catalog.
    for (const row of rows) {
      for (const id of row.answer) {
        assert.ok(StudyRulesTest.phrase(id), `Need ${row.n} names the phrase ${id}, which is not in the catalog.`);
      }
    }
    // The stored result is this measurement: run tools/search-check/check.mjs after changing the search.
    const stored = JSON.parse(fs.readFileSync(new URL("../tools/search-check/result.json", import.meta.url), "utf8"));
    for (const key of ["needs", "answerable", "found", "foundFirst", "notInCatalog", "nothingShown", "somethingShown"]) {
      assert.equal(stored[key], measured[key], `tools/search-check/result.json is out of date (${key}).`);
    }
    assert.deepEqual(stored.missed, measured.missed);
  }

  /** Another way of asking is for the search only: no card carries it. */
  static testOtherWordingsStayInside() {
    const study = new Study(null);
    for (const phrase of PHRASES) {
      assert.ok(Array.isArray(phrase.ask) && phrase.ask.length > 0, `${phrase.id} has no other wording.`);
    }
    const card = study.findPhrases({ query: "the check please" }).phrases[0];
    assert.equal(card.id, "okaikei");
    assert.equal(card.meaning, "The bill, please");
    assert.equal("ask" in card, false);
    assert.equal(JSON.stringify(study.getState()).includes("the check please"), false);
  }

  /** Every phrase, with one long vowel left out of each word or written with a macron, must pass. */
  static testLongVowelsInEveryPhrase() {
    for (const phrase of PHRASES) {
      const dropped = phrase.romaji.split(" ")
        .map((word) => word.replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee/g, "e")).join(" ");
      assert.notEqual(Study.grade(phrase, dropped), "wrong", `${phrase.id}: "${dropped}" only misses long vowels.`);
      const macrons = phrase.romaji.replace(/ou|oo/g, "ō").replace(/uu/g, "ū").replace(/aa/g, "ā").replace(/ee/g, "ē");
      assert.equal(Study.grade(phrase, macrons), "correct", `${phrase.id}: "${macrons}" is the same answer with macrons.`);
    }
    // The end of one word and the start of the next are not one long vowel.
    const bigger = PHRASES.find((phrase) => phrase.id === "ookii");
    assert.equal(Study.grade(bigger, "motto okii no wa arimasu ka"), "close");
    assert.equal(Study.grade(bigger, "motto ōkii no wa arimasu ka"), "correct");
    assert.equal(Study.grade(bigger, "mottoookiinowaarimasuka"), "correct");
    assert.equal(Study.grade(bigger, "moto ookii no wa arimasu ka"), "wrong", "a dropped double consonant is another word");
  }

  /** Older Hepburn writes the n before b and p as m. */
  static testOlderHepburn() {
    for (const [id, answer] of [["kanpai", "kampai"], ["konbanwa", "kombanwa"], ["konbini", "kombini wa doko desu ka"], ["nanbansen", "nambansen desu ka"]]) {
      assert.equal(Study.grade(PHRASES.find((phrase) => phrase.id === id), answer), "correct", answer);
    }
  }

  /** Letters inside a romaji word are not a match: "taberaremasen" must not answer "beer". */
  static testSearchDoesNotMatchInsideRomajiWords() {
    const ids = (query) => Study.rank(query).map((phrase) => phrase.id);
    assert.deepEqual(ids("beer"), ["biiru"]);
    assert.equal(ids("send").includes("nanbansen"), false);
    for (const query of ["one", "and", "are", "may", "now", "done", "aid"]) {
      assert.deepEqual(ids(query), [], `"${query}" is not in any phrase.`);
    }
    // Romaji still finds its phrases: whole words, or the start of a word from four letters on.
    assert.equal(ids("sumimasen")[0], "sumimasen");
    assert.ok(ids("doko").includes("ekidoko"));
    assert.ok(ids("toire").includes("ekidoko"));
    assert.ok(ids("arig").includes("arigatou"));
    assert.ok(ids("kampai").includes("kanpai"));
    assert.equal(ids("arigato")[0], "arigatou", "a long vowel left out still finds it");
  }
}

test("every phrase has a unique id, a known situation and all its fields", StudyRulesTest.testCatalogShape);
test("each phrase's own romaji, reading and Japanese grade as correct", StudyRulesTest.testOwnAnswersAreCorrect);
test("grading accepts common spellings and marks a missing long vowel as close", StudyRulesTest.testGradingVariants);
test("no phrase accepts another phrase's answer", StudyRulesTest.testNoCrossAccept);
test("the catalog check passes catalog Japanese and flags anything else", StudyRulesTest.testCatalogCheck);
test("search explains an empty result and refuses an unknown situation", StudyRulesTest.testSearch);
test("the search finds what travelers ask for, measured on a public phrasebook", StudyRulesTest.testSearchAgainstTravelerNeeds);
test("other wordings are for the search only and never reach a card", StudyRulesTest.testOtherWordingsStayInside);
test("every phrase passes with a long vowel left out or written with a macron", StudyRulesTest.testLongVowelsInEveryPhrase);
test("older Hepburn spellings with m before b and p are accepted", StudyRulesTest.testOlderHepburn);
test("the search does not match letters inside a romaji word", StudyRulesTest.testSearchDoesNotMatchInsideRomajiWords);
test("deck and quiz refuse bad ids, repeats and a second grading", StudyRulesTest.testDeckAndQuiz);
test("erasing needs the current version", StudyRulesTest.testEraseNeedsCurrentVersion);
test("a second tab takes in the first tab's save instead of writing over it", StudyRulesTest.testOtherTabIsNotOverwritten);
test("taking in another tab's save closes a deck card that is gone and refuses a stale erase", StudyRulesTest.testAdoptClosesAGoneDeckCard);
