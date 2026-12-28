// The page: it draws the phrases, the quiz, the deck and the progress, and its buttons
// and forms call the same operations the assistant calls. App.page is the one page object.

import { PHRASES, SITUATIONS } from "./js/phrases.js";
import { ReplyGuard } from "./js/guard.js";
import { Study } from "./js/study.js";
import { Voice } from "./js/voice.js";

export class App {
  /** The one page object. site-actions.js and site.js use it. */
  static page = null;
  /** How long the voice line keeps a reason on show. 0 keeps it until the next press. */
  static PROBLEM_MS = 9000;

  constructor(doc, storage, clock, voice) {
    this.doc = doc;
    this.study = new Study(storage, clock);
    this.view = { situation: SITUATIONS[0].id, query: "" };
    // Without a browser's speech engine, the voice refuses and says why.
    this.voice = voice || new Voice(null, null);
    this.voiceNote = 0;
  }

  static start() {
    let storage = null;
    try {
      storage = window.localStorage;
    } catch (error) {
      storage = null;
    }
    let voice = null;
    try {
      voice = new Voice(window.speechSynthesis, window.SpeechSynthesisUtterance);
    } catch (error) {
      voice = null;
    }
    App.page = new App(document, storage, undefined, voice);
    App.page.bind();
    App.page.render();
    // Another tab saved the study record: show it here too, so the two tabs agree.
    try {
      window.addEventListener("storage", (event) => {
        if (event.key === Study.STORAGE_KEY || event.key === null) {
          App.page.adoptOtherTab();
        }
      });
    } catch (error) {
      // No window: the page then simply does not hear other tabs.
    }
    return App.page;
  }

  /** Take in what another tab saved, and draw the page again from it. */
  adoptOtherTab() {
    this.study.adopt();
    this.render();
  }

  el(id) {
    return this.doc.getElementById(id);
  }

  // ---- Reads -------------------------------------------------------------------------

  catalogIds() {
    return Study.phraseIds();
  }

  situationIds() {
    return Study.situationIds();
  }

  /** Facts that exist only in the page's HTML, and the links it offers. */
  pageFacts() {
    const text = (id) => {
      const element = this.el(id);
      return element ? element.textContent.trim() : null;
    };
    const href = (id) => {
      const element = this.el(id);
      return element ? element.href : null;
    };
    return {
      grading: text("fact-grading"),
      storage: text("fact-storage"),
      scope: text("fact-scope"),
      links: { aboutOpenAgenticWeb: href("link-spec"), source: href("link-source") },
    };
  }

  getState() {
    return {
      ...this.study.getState(),
      showing: { situation: this.view.situation, search: this.view.query },
      pageFacts: this.pageFacts(),
    };
  }

  findPhrases(input) {
    return this.study.findPhrases(input);
  }

  checkReset(input) {
    return this.study.checkReset(input);
  }

  // ---- Operations: each changes state, redraws, and returns a receipt ------------------

  /** Show a situation or search results in the Phrases panel. */
  showPhrases(input) {
    const result = this.study.findPhrases(input);
    if (!result.ok) {
      return result;
    }
    if (input && input.situation) {
      // Where an emptied search box goes back to.
      this.lastSituation = input.situation;
    }
    this.view = {
      situation: (input && input.situation) || null,
      query: ((input && input.query) || "").trim(),
    };
    this.clearMessage("search-message");
    this.renderPhrases();
    return result;
  }

  addToDeck(id) {
    const result = this.study.addToDeck(id);
    if (result.ok) {
      this.clearMessage("search-message");
      // "Your deck and progress were erased." is no longer true of the deck.
      this.clearMessage("reset-message");
      this.renderPhrases();
      this.renderDeck();
    }
    return result;
  }

  removeFromDeck(id) {
    const result = this.study.removeFromDeck(id);
    if (result.ok) {
      this.clearMessage("search-message");
      this.renderPhrases();
      this.renderDeck();
    }
    return result;
  }

  startQuiz(input) {
    const result = this.study.startQuiz(input);
    if (result.ok) {
      // The player may show the very phrase the new card asks for.
      this.clearCue();
      this.clearMessage("quiz-message");
      this.el("quiz-from").value = result.quiz.from;
      this.renderQuiz();
      // The deck, which sits beside the card, hides the phrase the card asks for. The
      // Phrases panel does not: it is the phrasebook, and the visitor chooses to open it.
      this.renderDeck();
    }
    return result;
  }

  checkAnswer(input) {
    const result = this.study.checkAnswer(input);
    if (result.ok) {
      this.clearMessage("quiz-message");
      this.renderQuiz();
      this.renderDeck();
    }
    return result;
  }

  resetProgress(input) {
    const result = this.study.resetProgress(input);
    if (result.ok) {
      this.clearMessage("reset-message");
      this.clearMessage("quiz-message");
      this.render();
      this.el("reset-message").textContent = "Your deck and progress were erased.";
    }
    return result;
  }

  /**
   * Read a phrase aloud with the device's own Japanese voice, and say so in the page's
   * voice line while it plays. Every Listen button ends up here, and only a press on one
   * does: the tutor cannot call it. It changes no record. Sound starts a moment after
   * the call, so this returns a promise of the receipt.
   *
   * :param input: {id, slow?}.
   */
  sayPhrase(input) {
    const phrase = Study.phrase(input && input.id);
    if (!phrase) {
      return Promise.resolve({ ok: false, field: "id", reason: "No phrase has that id." });
    }
    const slow = Boolean(input.slow);
    return this.voice.speak(Study.spokenText(phrase), { slow }).then((result) => {
      if (!result.ok) {
        return result;
      }
      const note = this.showVoice(`Playing “${phrase.romaji}”${slow ? " slowly" : ""} · ${result.voice}`, false);
      result.finished.then(() => this.clearVoice(note));
      return { ok: true, played: { id: phrase.id, romaji: phrase.romaji, speed: result.speed } };
    });
  }

  /**
   * The tutor's way to let the visitor hear a phrase: put it in the page's player, a
   * line with its own Listen and Slowly buttons. Nothing plays until the visitor presses
   * one, so no tutor and no program can make a device talk. It refuses the open quiz
   * card, whose answer is hidden. It changes no record.
   *
   * :param input: {id}.
   */
  cuePhrase(input) {
    const check = this.study.checkTutorMayCue(input && input.id);
    if (!check.ok) {
      return check;
    }
    const phrase = Study.phrase(input.id);
    this.showCue(phrase);
    return { ok: true, cued: { id: phrase.id, romaji: phrase.romaji }, note: Study.CUE_NOTE };
  }

  // ---- Drawing -----------------------------------------------------------------------

  clearMessage(id) {
    const element = this.el(id);
    if (element) {
      element.textContent = "";
    }
  }

  /**
   * Put a line in the page's voice line: what is playing, or why it cannot play.
   *
   * :return: The line's number, for clearVoice.
   */
  showVoice(text, problem) {
    this.voiceNote += 1;
    const line = this.el("voice-status");
    if (line) {
      line.textContent = text;
      line.className = problem ? "voice-status problem" : "voice-status";
    }
    return this.voiceNote;
  }

  /** Empty the voice line, unless a newer line has replaced the one given. */
  clearVoice(note) {
    const line = this.el("voice-status");
    if (line && note === this.voiceNote) {
      line.textContent = "";
    }
  }

  /** Fill the page's player with one phrase: its name, Listen, Slowly and Close. */
  showCue(phrase) {
    const cue = this.el("voice-cue");
    if (!cue) {
      return;
    }
    const close = this.make("button", "ghost small", "Close");
    close.type = "button";
    close.dataset.closeCue = "true";
    close.setAttribute("aria-label", "Close the phrase from the tutor");
    // The three buttons wrap to the next line together, under a long phrase.
    const buttons = this.make("span", "cue-buttons");
    buttons.append(this.listenButton(phrase, false, true), this.listenButton(phrase, true, true), close);
    cue.replaceChildren(this.make("span", "cue-name", `Hear “${phrase.romaji}”`), buttons);
  }

  /** Empty the page's player. */
  clearCue() {
    const cue = this.el("voice-cue");
    if (cue) {
      cue.replaceChildren();
    }
  }

  /** A Listen button for a phrase. bind() finds it by data-speak. */
  listenButton(phrase, slow, small) {
    const button = this.make("button", small ? "ghost small" : "ghost", slow ? "Slowly" : "Listen");
    button.type = "button";
    button.dataset.speak = phrase.id;
    if (slow) {
      button.dataset.slow = "true";
    }
    button.setAttribute("aria-label", `${slow ? "Listen slowly to" : "Listen to"} ${phrase.romaji}`);
    return button;
  }

  make(tag, className, text) {
    const element = this.doc.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  render() {
    this.renderTabs();
    this.renderPhrases();
    this.renderQuizOptions();
    this.renderQuiz();
    this.renderDeck();
    const url = this.el("network-url");
    if (url) {
      url.textContent = new URL("hitokoto", this.doc.baseURI).href;
    }
  }

  renderTabs() {
    const tabs = this.el("situation-tabs");
    tabs.replaceChildren(...SITUATIONS.map((situation) => {
      const button = this.make("button", "tab", situation.name);
      button.type = "button";
      button.dataset.situation = situation.id;
      return button;
    }));
  }

  renderPhrases() {
    const { situation, query } = this.view;
    for (const button of this.el("situation-tabs").children) {
      button.setAttribute("aria-pressed", String(!query && button.dataset.situation === situation));
    }
    const current = SITUATIONS.find((entry) => entry.id === situation);
    const result = this.study.findPhrases({ situation: query ? null : situation, query });
    this.el("situation-about").textContent = query
      ? `${result.matches} phrase${result.matches === 1 ? "" : "s"} for “${query}”${result.matches > result.shown ? `, showing the first ${result.shown}` : ""}.`
      : (current ? current.blurb : "");
    const input = this.el("search-input");
    if (input.value.trim() !== query) {
      input.value = query;
    }
    this.el("phrase-list").replaceChildren(...result.phrases.map((phrase) => this.phraseItem(phrase)));
  }

  phraseItem(phrase) {
    const item = this.make("li", "phrase");
    const text = this.make("div", "phrase-text");
    const japanese = this.make("p", "jp", phrase.japanese);
    japanese.lang = "ja";
    text.append(japanese);
    if (phrase.reading !== phrase.japanese) {
      const reading = this.make("p", "reading", phrase.reading);
      reading.lang = "ja";
      text.append(reading);
    }
    text.append(this.make("p", "romaji", phrase.romaji), this.make("p", "meaning", phrase.meaning), this.make("p", "note", phrase.note));
    const button = this.make("button", phrase.inDeck ? "ghost" : "primary", phrase.inDeck ? "Saved ✓ (remove)" : "Save");
    button.type = "button";
    button.dataset.deckToggle = phrase.id;
    button.setAttribute("aria-label", `${phrase.inDeck ? "Remove" : "Save"} ${phrase.romaji}`);
    const actions = this.make("div", "phrase-actions");
    actions.append(this.listenButton(phrase, false, false), this.listenButton(phrase, true, false), button);
    item.append(text, actions);
    return item;
  }

  renderQuizOptions() {
    const select = this.el("quiz-from");
    const previous = select.value || "all";
    const options = [["all", "All phrases"], ["deck", "My deck"], ...SITUATIONS.map((situation) => [situation.id, situation.name])];
    select.replaceChildren(...options.map(([value, label]) => {
      const option = this.make("option", "", label);
      option.value = value;
      return option;
    }));
    select.value = previous;
  }

  renderQuiz() {
    const state = this.study.getState();
    const card = this.el("quiz-card");
    const result = this.el("quiz-result");
    card.hidden = !state.quiz;
    if (state.quiz) {
      this.el("quiz-question").textContent = state.quiz.question;
      this.el("quiz-answer").value = "";
    }
    result.hidden = !state.lastAnswer;
    if (state.lastAnswer) {
      const answer = state.lastAnswer;
      const japanese = this.make("p", "jp", answer.correctAnswer.japanese);
      japanese.lang = "ja";
      // The card is graded, so hearing the answer gives nothing away.
      const listen = this.make("p", "listen-row");
      listen.append(this.listenButton(answer.correctAnswer, false, true), this.listenButton(answer.correctAnswer, true, true));
      result.className = `quiz-result ${answer.verdict}`;
      result.replaceChildren(
        this.make("p", "verdict", answer.verdictText),
        this.make("p", "yours", `You answered: ${answer.yourAnswer}`),
        japanese,
        this.make("p", "romaji", answer.correctAnswer.romaji),
        this.make("p", "meaning", answer.correctAnswer.meaning),
        this.make("p", "note", answer.correctAnswer.note),
        listen,
        this.make("p", "tally", `This phrase: ${answer.correctOnThisPhrase} correct of ${answer.triesOnThisPhrase}.`),
      );
    } else {
      result.replaceChildren();
    }
  }

  renderDeck() {
    const state = this.study.getState();
    this.el("deck-empty").hidden = state.deck.length > 0;
    this.el("deck-list").replaceChildren(...state.deck.map((entry) => {
      const item = this.make("li", "deck-item");
      const text = this.make("div", "deck-text");
      if (entry.hidden) {
        // The open quiz card asks for this phrase: no Japanese, no romaji and no Listen.
        text.append(this.make("span", "meaning", entry.meaning), this.make("span", "romaji", entry.hidden));
        const count = this.make("span", "tally", entry.tries ? `${entry.correct}/${entry.tries}` : "new");
        item.append(text, count);
        return item;
      }
      const japanese = this.make("span", "jp", entry.japanese);
      japanese.lang = "ja";
      text.append(japanese, this.make("span", "romaji", entry.romaji), this.make("span", "meaning", entry.meaning));
      const tally = this.make("span", "tally", entry.tries ? `${entry.correct}/${entry.tries}` : "new");
      const button = this.make("button", "ghost small", "Remove");
      button.type = "button";
      button.dataset.deckToggle = entry.id;
      button.setAttribute("aria-label", `Remove ${entry.romaji}`);
      item.append(text, tally, this.listenButton(entry, false, true), button);
      return item;
    }));
    const progress = state.progress;
    const rows = [
      ["Answers", `${progress.answersCorrect} correct of ${progress.answersGiven} (${progress.accuracy})`],
      ["Learned", `${progress.phrasesLearned} of ${progress.phrasesTotal} phrases`],
      ["Streak", `${progress.currentStreak} now, best ${progress.bestStreak}`],
    ];
    this.el("progress").replaceChildren(...rows.flatMap(([label, value]) => [this.make("dt", "", label), this.make("dd", "", value)]));
    this.el("progress").title = progress.learnedRule;
  }

  // ---- The page's own buttons and forms: they call the operations above ----------------

  bind() {
    this.el("situation-tabs").addEventListener("click", (event) => {
      const button = event.target.closest("[data-situation]");
      if (button) {
        this.showPhrases({ situation: button.dataset.situation });
      }
    });
    const search = () => {
      const query = this.el("search-input").value;
      const result = this.showPhrases(query.trim() ? { query } : { situation: this.view.situation || this.lastSituation || SITUATIONS[0].id });
      if (!result.ok) {
        this.el("search-message").textContent = result.reason;
      }
    };
    this.el("search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      search();
    });
    this.el("search-input").addEventListener("input", search);
    const toggle = (event) => {
      const button = event.target.closest("[data-deck-toggle]");
      if (!button) {
        return;
      }
      const id = button.dataset.deckToggle;
      const inDeck = this.study.getState().deck.some((entry) => entry.id === id);
      const result = inDeck ? this.removeFromDeck(id) : this.addToDeck(id);
      if (!result.ok) {
        this.el("search-message").textContent = result.reason;
      }
    };
    this.el("phrase-list").addEventListener("click", toggle);
    this.el("deck-list").addEventListener("click", toggle);
    // Listen and Slowly, wherever they are: in a phrase card, the deck, a quiz result or
    // the player the tutor filled. A reason the voice gives, such as a device with no
    // Japanese voice, goes to the voice line.
    const listen = (event) => {
      const button = event.target.closest("[data-speak]");
      if (!button) {
        return;
      }
      this.sayPhrase({ id: button.dataset.speak, slow: button.dataset.slow === "true" }).then((result) => {
        // A phrase replaced by a newer press is not a problem: the newer one has the line.
        if (!result.ok && result.reason !== Voice.REPLACED) {
          const note = this.showVoice(result.reason, true);
          if (App.PROBLEM_MS > 0) {
            setTimeout(() => this.clearVoice(note), App.PROBLEM_MS);
          }
        }
      });
    };
    for (const id of ["phrase-list", "deck-list", "quiz-result", "voice-cue"]) {
      this.el(id).addEventListener("click", listen);
    }
    this.el("voice-cue").addEventListener("click", (event) => {
      if (event.target.closest("[data-close-cue]")) {
        this.clearCue();
      }
    });
    this.el("voice-status").addEventListener("click", () => this.clearVoice(this.voiceNote));
    this.el("quiz-start").addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.startQuiz({ from: this.el("quiz-from").value });
      if (result.ok) {
        this.el("quiz-answer").focus();
      } else {
        this.el("quiz-message").textContent = result.reason;
      }
    });
    this.el("quiz-answer-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const state = this.study.getState();
      const result = this.checkAnswer({ phraseId: state.quiz ? state.quiz.phraseId : "", answer: this.el("quiz-answer").value });
      if (!result.ok) {
        this.el("quiz-message").textContent = result.reason;
      }
    });
    const dialog = this.el("reset-dialog");
    this.el("reset-button").addEventListener("click", () => {
      const version = this.study.getState().version;
      const check = this.checkReset({ expectedVersion: version });
      if (!check.ok) {
        this.el("reset-message").textContent = check.reason;
        return;
      }
      this.clearMessage("reset-message");
      this.el("reset-dialog-details").textContent = App.eraseSummary(check.wouldErase);
      dialog.dataset.version = String(version);
      dialog.showModal();
    });
    this.el("reset-keep").addEventListener("click", () => dialog.close());
    this.el("reset-confirm").addEventListener("click", () => {
      dialog.close();
      const result = this.resetProgress({ expectedVersion: Number(dialog.dataset.version) });
      if (!result.ok) {
        // The reason for a changed record is written for the tutor, so the visitor gets their own.
        this.el("reset-message").textContent = result.reason === Study.CHANGED_REASON
          ? "Your deck changed while this was open, so nothing was erased. Press Erase again to see what would go."
          : result.reason;
      }
    });
  }

  /** One sentence on what erasing removes, for the page's dialog and the assistant's. */
  static eraseSummary(wouldErase) {
    const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
    return `This removes ${plural(wouldErase.deckPhrases, "phrase")} from your deck and ${plural(wouldErase.answersRecorded, "recorded answer")}, including your best streak of ${wouldErase.bestStreak}.`;
  }
}

if (typeof document !== "undefined" && document.getElementById("phrase-list")) {
  App.start();
  const panel = document.getElementById("agent-app");
  if (panel) {
    new ReplyGuard(panel).start();
  }
}

export { PHRASES, SITUATIONS };
