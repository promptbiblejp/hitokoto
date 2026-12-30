// The site's rules: the phrase search, the study deck, the quiz and its grading, and the
// progress record. No DOM here, so the page, the assistant and the tests share one set
// of rules. Refusals are returned as {ok: false, reason, field}; nothing changes then.

import { PHRASES, SITUATIONS } from "./phrases.js";

export class Study {
  static JAPANESE_RUN = /[぀-ヿ㐀-鿿々]+/g;
  static NO_MATCH_GUIDANCE = "The catalog has no phrase for this. Tell the visitor Hitokoto has no checked phrase for it and name the situations it covers. Do not write, translate or suggest any Japanese of your own.";
  static catalogText = "";
  static AFTER_GRADING = "Show the visitor this verdict, the correct phrase with its romaji and its note now, then ask whether they want another card. Do not start a new card until they say so.";
  static QUIZ_CARD_IS_HIDDEN = "That phrase is the open quiz card, so offering it to hear would give the answer away. Ask the visitor to answer the card first.";
  static CUE_NOTE = "The page now shows Listen and Slowly buttons for this phrase at the top of the screen. Nothing plays until the visitor presses one, so ask them to press it and do not say that it played. Their own device reads the checked text: it is not a recording, and the page cannot hear the visitor.";
  static STORAGE_KEY = "hitokoto.v1";
  static MAX_RESULTS = 20;
  static MAX_QUERY = 60;
  static MAX_ANSWER = 120;

  /**
   * :param storage: An object with getItem and setItem, such as localStorage, or null.
   * :param clock: A function that returns the current Date.
   */
  constructor(storage, clock) {
    this.storage = storage;
    this.clock = clock || (() => new Date());
    this.data = Study.load(storage);
    this.quiz = null;
    this.lastAnswer = null;
  }

  static empty() {
    return { version: 0, deck: [], stats: {}, streak: 0, bestStreak: 0 };
  }

  static load(storage) {
    const data = Study.empty();
    try {
      const saved = JSON.parse((storage && storage.getItem(Study.STORAGE_KEY)) || "null");
      if (saved && typeof saved === "object") {
        const known = new Set(PHRASES.map((phrase) => phrase.id));
        data.version = Number.isInteger(saved.version) && saved.version >= 0 ? saved.version : 0;
        data.deck = Array.isArray(saved.deck) ? [...new Set(saved.deck.filter((id) => known.has(id)))] : [];
        data.streak = Number.isInteger(saved.streak) && saved.streak >= 0 ? saved.streak : 0;
        data.bestStreak = Number.isInteger(saved.bestStreak) && saved.bestStreak >= 0 ? saved.bestStreak : 0;
        for (const [id, entry] of Object.entries(saved.stats || {})) {
          if (known.has(id) && entry && Number.isInteger(entry.tries) && Number.isInteger(entry.correct)
              && entry.tries >= 0 && entry.correct >= 0 && entry.correct <= entry.tries) {
            data.stats[id] = { tries: entry.tries, correct: entry.correct };
          }
        }
      }
    } catch (error) {
      // A broken record starts the visitor fresh; the page still works.
    }
    return data;
  }

  save() {
    this.data.version += 1;
    try {
      if (this.storage) {
        this.storage.setItem(Study.STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch (error) {
      // Private browsing may refuse storage. The record then lasts until the tab closes.
    }
  }

  /**
   * Take in the record another tab of the same browser just saved. Without this, the
   * next save here would write this tab's older copy over the other tab's work.
   *
   * The open quiz card stays, unless it came from the deck and its phrase has left it.
   * The version moves, so an erase that was confirmed against the older record is refused.
   */
  adopt() {
    this.data = Study.load(this.storage);
    if (this.quiz && this.quiz.from === "deck" && !this.data.deck.includes(this.quiz.phraseId)) {
      this.quiz = null;
    }
  }

  static phrase(id) {
    return PHRASES.find((phrase) => phrase.id === id) || null;
  }

  static phraseIds() {
    return PHRASES.map((phrase) => phrase.id);
  }

  static situationIds() {
    return SITUATIONS.map((situation) => situation.id);
  }

  static card(phrase) {
    return {
      id: phrase.id,
      situation: phrase.situation,
      japanese: phrase.jp,
      reading: phrase.kana,
      romaji: phrase.romaji,
      meaning: phrase.en,
      note: phrase.note,
    };
  }

  /**
   * The text handed to the device's voice for a phrase: its "say" text when it has one,
   * otherwise the phrase as written. It is never shown.
   */
  static spokenText(phrase) {
    return phrase.say || phrase.jp;
  }

  /**
   * The check for the tutor putting a phrase in the page's player. Changes nothing. The
   * open quiz card is refused: hearing it would give the answer away. The page's own
   * Listen buttons do not use this check, because the Phrases panel already shows every
   * phrase.
   *
   * :param id: The phrase id.
   */
  checkTutorMayCue(id) {
    if (!Study.phrase(id)) {
      return { ok: false, field: "id", reason: "No phrase has that id." };
    }
    if (this.quiz && this.quiz.phraseId === id) {
      return { ok: false, field: "id", reason: Study.QUIZ_CARD_IS_HIDDEN };
    }
    return { ok: true };
  }

  /**
   * Today's date, worked out from the clock each time, in both forms.
   */
  today() {
    const now = this.clock();
    const pad = (value) => String(value).padStart(2, "0");
    return {
      date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      text: now.toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "short", day: "numeric" }),
    };
  }

  progress() {
    let tries = 0;
    let correct = 0;
    let practised = 0;
    let learned = 0;
    for (const entry of Object.values(this.data.stats)) {
      tries += entry.tries;
      correct += entry.correct;
      practised += 1;
      if (entry.correct >= 3) {
        learned += 1;
      }
    }
    return {
      answersGiven: tries,
      answersCorrect: correct,
      accuracy: tries === 0 ? "no answers yet" : `${Math.round((correct / tries) * 100)}%`,
      phrasesPractised: practised,
      phrasesLearned: learned,
      learnedRule: "A phrase counts as learned after 3 correct answers.",
      phrasesTotal: PHRASES.length,
      currentStreak: this.data.streak,
      bestStreak: this.data.bestStreak,
    };
  }

  /**
   * The whole state as plain JSON: copies, never live objects.
   */
  getState() {
    return {
      today: this.today(),
      version: this.data.version,
      situations: SITUATIONS.map((situation) => ({
        id: situation.id,
        name: situation.name,
        about: situation.blurb,
        phrases: PHRASES.filter((phrase) => phrase.situation === situation.id).length,
      })),
      // The phrase the open quiz card asks for is in the deck without its Japanese: the
      // deck sits next to the card, and the tutor reads this state before it grades.
      deck: this.data.deck.map((id) => {
        const phrase = Study.phrase(id);
        const stat = this.data.stats[id] || { tries: 0, correct: 0 };
        if (this.quiz && this.quiz.phraseId === id) {
          return { id, japanese: null, romaji: null, meaning: phrase.en, tries: stat.tries, correct: stat.correct, hidden: Study.HIDDEN_NOTE };
        }
        return { id, japanese: phrase.jp, romaji: phrase.romaji, meaning: phrase.en, tries: stat.tries, correct: stat.correct };
      }),
      progress: this.progress(),
      quiz: this.quiz ? this.quizCard() : null,
      lastAnswer: this.lastAnswer ? { ...this.lastAnswer } : null,
    };
  }

  /**
   * Search the catalog. Changes nothing.
   *
   * :param input: {situation?, query?}. With neither, the first phrases of the catalog.
   */
  findPhrases(input) {
    const situation = input && input.situation;
    const query = ((input && input.query) || "").trim();
    if (situation !== undefined && situation !== null && situation !== "" && !Study.situationIds().includes(situation)) {
      return { ok: false, field: "situation", reason: `Unknown situation. Use one of: ${Study.situationIds().join(", ")}.` };
    }
    if (query.length > Study.MAX_QUERY) {
      return { ok: false, field: "query", reason: `Search for ${Study.MAX_QUERY} characters or fewer.` };
    }
    const matches = query ? Study.rank(query, situation) : PHRASES.filter((phrase) => !situation || phrase.situation === situation);
    const result = {
      ok: true,
      matches: matches.length,
      shown: Math.min(matches.length, Study.MAX_RESULTS),
      phrases: matches.slice(0, Study.MAX_RESULTS).map((phrase) => ({ ...Study.card(phrase), inDeck: this.data.deck.includes(phrase.id) })),
    };
    if (matches.length === 0) {
      result.guidance = Study.NO_MATCH_GUIDANCE;
    }
    return result;
  }

  /**
   * The phrases a query finds, best first. Measured against a public phrasebook's list of
   * what travelers ask for (see tools/search-check): a visitor types a whole sentence, an
   * assistant sends one or two words, and both must reach the same phrase.
   *
   * Japanese in the query finds the phrase that contains it. Romaji finds the phrase when it
   * is whole romaji words of it, or the start of one from four letters on: "taberaremasen"
   * contains the letters b-e-r, and a search for "beer" must not find it. The words
   * that carry no meaning in a request (the, is, please, where...) are then dropped, and a phrase
   * matches when at least half of the remaining words are in its meaning or in another way
   * of asking for it, or when all of them are in its meaning, its other wordings and its note.
   * A situation moves that situation's phrases up. It does not hide the others: the toilet is
   * under trains, and a visitor in a restaurant still needs it.
   */
  static rank(query, situation) {
    const needle = Study.loose(query);
    const japanese = PHRASES.filter((phrase) => phrase.jp.includes(query) || phrase.kana.includes(query));
    const spelled = PHRASES.filter((phrase) => !japanese.includes(phrase) && needle.length >= 3 && Study.spells(phrase, needle));
    const written = [...japanese, ...spelled];
    const all = Study.words(query);
    const words = Study.words(query, true);
    const whole = all.join(" ");
    const scored = [];
    for (const phrase of PHRASES) {
      if (japanese.includes(phrase)) {
        continue;
      }
      const index = Study.searchIndex(phrase);
      let score = 0;
      let own = false;
      if (words.length === 0) {
        // Only filler words, such as "thank you" has none left: the whole query must be one of the wordings.
        score = index.wordings.includes(whole) ? 3 : 0;
        own = score > 0;
      } else {
        const strong = words.filter((word) => index.strong.some((own) => Study.sameWord(word, own))).length;
        const weak = words.filter((word) => !index.strong.some((own) => Study.sameWord(word, own)) && index.weak.some((own) => Study.sameWord(word, own))).length;
        // More than half of the words must be the phrase's own, or every word must be found.
        // One shared word out of two ("call a doctor" and "call the police") is not a match.
        if (strong > 0 && strong >= Math.ceil(words.length * 0.6) || strong + weak === words.length) {
          score = (strong * 3 + weak) / words.length + (index.wordings.includes(whole) ? 2 : 0);
          own = strong > 0;
        }
      }
      if (score > 0) {
        scored.push({ phrase, own, score: score + (situation && phrase.situation === situation ? 0.5 : 0) });
      }
    }
    scored.sort((one, other) => other.score - one.score);
    const best = scored.length ? scored[0].score : 0;
    // A phrase far below the best match is noise next to it, and so is any other phrase next
    // to one that is asked for word for word ("how much" is not "thank you very much").
    const exact = scored.filter((entry) => Study.searchIndex(entry.phrase).wordings.includes(whole));
    const kept = exact.length ? exact : scored.filter((entry) => entry.score >= best * 0.6);
    const meant = kept.map((entry) => entry.phrase);
    // Romaji that is in a phrase comes before a phrase that only mentions the word in its
    // note. An English word that is a phrase's own meaning comes before romaji it happens to spell.
    const english = kept.some((entry) => entry.own);
    const rest = spelled.filter((phrase) => !meant.includes(phrase));
    const entire = spelled.filter((phrase) => Study.loose(phrase.romaji) === needle);
    const first = english ? [...entire, ...meant.filter((phrase) => !entire.includes(phrase)), ...rest.filter((phrase) => !entire.includes(phrase))]
      : [...spelled, ...meant.filter((phrase) => !spelled.includes(phrase))];
    return [...japanese, ...first];
  }

  /**
   * True when `needle` (romaji in its search form) is whole words of the phrase's romaji,
   * or begins at a word and is at least four letters long.
   */
  static spells(phrase, needle) {
    const words = phrase.romaji.split(/\s+/).map((word) => Study.loose(word)).filter(Boolean);
    for (let first = 0; first < words.length; first += 1) {
      if (!words.slice(first).join("").startsWith(needle)) {
        continue;
      }
      if (needle.length >= 4) {
        return true;
      }
      let length = 0;
      for (let last = first; last < words.length && length < needle.length; last += 1) {
        length += words[last].length;
      }
      if (length === needle.length) {
        return true;
      }
    }
    return false;
  }

  static STOP_WORDS = new Set(("a an the i im id ill ive me my we our you your it its this that these those is are am be was were "
    + "do does did dont can cant could may might will would shall should to of in on at for with by from and or but if so "
    + "please have has had need want like get got there here some any one very too also just really "
    + "what where when which who why how about yes no ok okay s t d ll ve re m").split(" "));

  /**
   * Lower-case words of a piece of English, without punctuation, each in its search form.
   *
   * :param meaningOnly: Leave out the filler words.
   */
  static words(text, meaningOnly = false) {
    return String(text || "").toLowerCase().replace(/[’']/g, "")
      // Words that are one thing whether written apart, joined or with a hyphen: check in is not the check.
      .replace(/\b(check|wi|tax|duty)[\s-]+(in|out|fi|free)\b/g, "$1$2")
      .replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean)
      .filter((word) => !meaningOnly || !Study.STOP_WORDS.has(word)).map(Study.stem);
  }

  /** A word without its plural or verb ending: cards and card, tickets and ticket, looking and look. */
  static stem(word) {
    if (word.length > 5 && word.endsWith("ing")) {
      return word.slice(0, -3);
    }
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
      return word.slice(0, -1);
    }
    return word;
  }

  /** Whether two search words are the same word in two forms, such as allergy and allergic. */
  static sameWord(one, other) {
    if (one === other) {
      return true;
    }
    const shorter = Math.min(one.length, other.length);
    // A joined word is only itself: checkin is not a form of check.
    if (shorter < 5 || Study.JOINED_WORDS.test(one) || Study.JOINED_WORDS.test(other)) {
      return false;
    }
    let shared = 0;
    while (shared < shorter && one[shared] === other[shared]) {
      shared += 1;
    }
    return shared >= 5 && shared >= Math.max(one.length, other.length) - 3;
  }

  static JOINED_WORDS = /^(checkin|checkout|wifi|taxfree|dutyfree)$/;
  static searchIndexes = new Map();

  static searchIndex(phrase) {
    if (!Study.searchIndexes.has(phrase.id)) {
      const wordings = [phrase.en, ...phrase.en.split(/[/(]/), ...(phrase.ask || [])].map((text) => Study.words(text).join(" ")).filter(Boolean);
      const strong = [...new Set([phrase.en, ...(phrase.ask || [])].flatMap((text) => Study.words(text, true)))];
      const weak = [...new Set(Study.words(phrase.note, true))];
      Study.searchIndexes.set(phrase.id, { wordings, strong, weak });
    }
    return Study.searchIndexes.get(phrase.id);
  }

  /**
   * The Japanese in a piece of text that is not in the catalog. The page runs this on every
   * tutor reply, so a phrase the model made up is flagged even if the model ignores its rules.
   * Returns the unknown runs of kana and kanji, each once, in order.
   */
  static uncheckedJapanese(text) {
    const runs = String(text || "").match(Study.JAPANESE_RUN) || [];
    const haystack = Study.catalogJapanese();
    const unknown = [];
    for (const run of runs) {
      if (!haystack.includes(run) && !unknown.includes(run)) {
        unknown.push(run);
      }
    }
    return unknown;
  }

  /** Every catalog phrase and reading, punctuation removed, joined with a separator. */
  static catalogJapanese() {
    if (!Study.catalogText) {
      Study.catalogText = PHRASES
        .flatMap((phrase) => [phrase.jp, phrase.kana])
        .map((value) => (value.match(Study.JAPANESE_RUN) || []).join("|"))
        .join("|");
    }
    return Study.catalogText;
  }

  addToDeck(id) {
    const phrase = Study.phrase(id);
    if (!phrase) {
      return { ok: false, field: "id", reason: "No phrase has that id." };
    }
    if (this.data.deck.includes(id)) {
      return { ok: false, field: "id", reason: `"${phrase.romaji}" is already in the deck.` };
    }
    this.data.deck.push(id);
    this.save();
    return { ok: true, added: Study.card(phrase), deckSize: this.data.deck.length, version: this.data.version };
  }

  removeFromDeck(id) {
    const phrase = Study.phrase(id);
    if (!phrase) {
      return { ok: false, field: "id", reason: "No phrase has that id." };
    }
    if (!this.data.deck.includes(id)) {
      return { ok: false, field: "id", reason: `"${phrase.romaji}" is not in the deck.` };
    }
    this.data.deck = this.data.deck.filter((entry) => entry !== id);
    this.save();
    return { ok: true, removed: { id, romaji: phrase.romaji }, deckSize: this.data.deck.length, version: this.data.version };
  }

  /** Why an erase is refused when the record is newer than the version it came with. */
  static CHANGED_REASON = "The study record changed since it was read. Read the state again.";

  /** What stands in for a phrase while the open quiz card asks for it. */
  static HIDDEN_NOTE = "Hidden while the quiz asks for it.";

  /**
   * The quiz card as the visitor sees it: the meaning, never the answer.
   */
  quizCard() {
    const phrase = Study.phrase(this.quiz.phraseId);
    return {
      phraseId: phrase.id,
      from: this.quiz.from,
      question: `How do you say this in Japanese? "${phrase.en}"`,
      answerWith: "romaji (such as arigatou) or hiragana",
    };
  }

  /**
   * Put the next quiz card on the page: the least practised phrase of the chosen set.
   *
   * :param input: {from}: a situation id, "deck" or "all".
   */
  startQuiz(input) {
    const from = (input && input.from) || "all";
    let pool;
    if (from === "all") {
      pool = PHRASES;
    } else if (from === "deck") {
      pool = this.data.deck.map((id) => Study.phrase(id));
      if (pool.length === 0) {
        return { ok: false, field: "from", reason: "The deck is empty. Add phrases to it first, or quiz a situation." };
      }
    } else if (Study.situationIds().includes(from)) {
      pool = PHRASES.filter((phrase) => phrase.situation === from);
    } else {
      return { ok: false, field: "from", reason: `Unknown set. Use "all", "deck" or one of: ${Study.situationIds().join(", ")}.` };
    }
    const previous = this.quiz ? this.quiz.phraseId : (this.lastAnswer ? this.lastAnswer.phraseId : null);
    const candidates = pool.length > 1 ? pool.filter((phrase) => phrase.id !== previous) : pool;
    const score = (phrase) => (this.data.stats[phrase.id] || { correct: 0 }).correct;
    const tries = (phrase) => (this.data.stats[phrase.id] || { tries: 0 }).tries;
    const next = candidates.reduce((best, phrase) => (
      score(phrase) < score(best) || (score(phrase) === score(best) && tries(phrase) < tries(best)) ? phrase : best
    ));
    this.quiz = { phraseId: next.id, from };
    this.lastAnswer = null;
    return { ok: true, quiz: this.quizCard(), version: this.data.version };
  }

  /**
   * Grade an answer to the quiz card on the page and record it.
   *
   * :param input: {phraseId, answer}.
   */
  checkAnswer(input) {
    const answer = ((input && input.answer) || "").trim();
    if (!this.quiz) {
      return { ok: false, field: "phraseId", reason: "No quiz card is open. Start a quiz first." };
    }
    if (!input || input.phraseId !== this.quiz.phraseId) {
      return { ok: false, field: "phraseId", reason: "That is not the quiz card on the page. Read the state for the current card." };
    }
    if (!answer) {
      return { ok: false, field: "answer", reason: "Type an answer first." };
    }
    if (answer.length > Study.MAX_ANSWER) {
      return { ok: false, field: "answer", reason: `Answer in ${Study.MAX_ANSWER} characters or fewer.` };
    }
    const phrase = Study.phrase(this.quiz.phraseId);
    const verdict = Study.grade(phrase, answer);
    const stat = this.data.stats[phrase.id] || { tries: 0, correct: 0 };
    stat.tries += 1;
    if (verdict !== "wrong") {
      stat.correct += 1;
      this.data.streak += 1;
      this.data.bestStreak = Math.max(this.data.bestStreak, this.data.streak);
    } else {
      this.data.streak = 0;
    }
    this.data.stats[phrase.id] = stat;
    const from = this.quiz.from;
    this.quiz = null;
    this.save();
    this.lastAnswer = {
      phraseId: phrase.id,
      from,
      yourAnswer: answer,
      verdict,
      verdictText: Study.VERDICTS[verdict],
      correctAnswer: Study.card(phrase),
      triesOnThisPhrase: stat.tries,
      correctOnThisPhrase: stat.correct,
    };
    return { ok: true, ...this.lastAnswer, progress: this.progress(), version: this.data.version, nextStep: Study.AFTER_GRADING };
  }

  static VERDICTS = {
    correct: "Correct.",
    close: "Correct, but watch the long vowels: Japanese holds them twice as long, and the romaji writes them out.",
    wrong: "Not quite.",
  };

  /**
   * Compare an answer with the phrase: exact in kana or romaji, or equal once long
   * vowels are ignored ("close").
   */
  static grade(phrase, answer) {
    const kana = Study.kana(answer);
    if (kana === Study.kana(phrase.kana) || kana === Study.kana(phrase.jp)) {
      return "correct";
    }
    const romaji = Study.romaji(answer);
    const expected = Study.romaji(phrase.romaji);
    // A macron on an o stands for "ou" or for "oo": tōi is tooi, arigatō is arigatou.
    if (romaji === expected || Study.romaji(answer, "oo") === expected) {
      return "correct";
    }
    // Long vowels are shortened word by word, so the end of one word and the start of the
    // next ("motto ookii") are not taken for one long vowel. Without spaces, as a whole.
    if (romaji && (Study.loose(answer) === Study.loose(phrase.romaji) || Study.short(romaji) === Study.short(expected))) {
      return "close";
    }
    return "wrong";
  }

  /** Kana form for comparing: katakana to hiragana, no spaces or punctuation. */
  static kana(text) {
    return text.normalize("NFKC")
      .replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
      .replace(/[\s　。、．，.!?！？・]/g, "");
  }

  /** Romaji form for comparing: Hepburn, lower case, letters only. `longO` is what ō stands for. */
  static romaji(text, longO = "ou") {
    return text.normalize("NFKC").toLowerCase()
      .replace(/ā/g, "aa").replace(/ī/g, "ii").replace(/ū/g, "uu").replace(/ē/g, "ee").replace(/ō/g, longO)
      .replace(/\bwo\b/g, "o")
      .replace(/[^a-z]/g, "")
      .replace(/sy/g, "sh").replace(/ty/g, "ch").replace(/zy/g, "j").replace(/jy/g, "j")
      .replace(/si/g, "shi").replace(/ti/g, "chi").replace(/tu/g, "tsu").replace(/zi/g, "ji")
      .replace(/(^|[^sc])hu/g, "$1fu")
      // Older Hepburn writes the n before b and p as m: kampai, kombanwa.
      .replace(/m(?=[bp])/g, "n");
  }

  /** Romaji with long vowels shortened, to tell "close" from "wrong". */
  static short(romaji) {
    return romaji.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee/g, "e");
  }

  /** Search form of romaji: the comparing form with long vowels shortened, word by word. */
  static loose(text) {
    return text.normalize("NFKC").split(/[\s　]+/).map((word) => Study.short(Study.romaji(word))).join("");
  }

  /**
   * The read-only check for erasing the record. resetProgress calls it first.
   */
  checkReset(input) {
    const expected = input ? input.expectedVersion : undefined;
    if (!Number.isInteger(expected)) {
      return { ok: false, field: "expectedVersion", reason: "Read the state first and pass its version." };
    }
    if (expected !== this.data.version) {
      return { ok: false, field: "expectedVersion", reason: Study.CHANGED_REASON };
    }
    const progress = this.progress();
    return { ok: true, wouldErase: { deckPhrases: this.data.deck.length, answersRecorded: progress.answersGiven, phrasesLearned: progress.phrasesLearned, bestStreak: this.data.bestStreak } };
  }

  /**
   * Erase the deck and every recorded answer. It cannot be undone.
   */
  resetProgress(input) {
    const check = this.checkReset(input);
    if (!check.ok) {
      return check;
    }
    const version = this.data.version;
    this.data = Study.empty();
    this.data.version = version;
    this.quiz = null;
    this.lastAnswer = null;
    this.save();
    return { ok: true, erased: check.wouldErase, version: this.data.version };
  }
}
