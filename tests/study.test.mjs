// Rules of the study record, the grading and the catalog check, tested without a page.
import test from "node:test";
import assert from "node:assert/strict";
import { Study } from "../js/study.js";
import { PHRASES, SITUATIONS } from "../js/phrases.js";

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
}

test("every phrase has a unique id, a known situation and all its fields", StudyRulesTest.testCatalogShape);
test("each phrase's own romaji, reading and Japanese grade as correct", StudyRulesTest.testOwnAnswersAreCorrect);
test("grading accepts common spellings and marks a missing long vowel as close", StudyRulesTest.testGradingVariants);
test("no phrase accepts another phrase's answer", StudyRulesTest.testNoCrossAccept);
test("the catalog check passes catalog Japanese and flags anything else", StudyRulesTest.testCatalogCheck);
test("search explains an empty result and refuses an unknown situation", StudyRulesTest.testSearch);
test("deck and quiz refuse bad ids, repeats and a second grading", StudyRulesTest.testDeckAndQuiz);
test("erasing needs the current version", StudyRulesTest.testEraseNeedsCurrentVersion);
