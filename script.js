// The page: it draws the phrases, the quiz, the deck and the progress, and its buttons
// and forms call the same operations the assistant calls. App.page is the one page object.

import { PHRASES, SITUATIONS } from "./js/phrases.js";
import { ReplyGuard } from "./js/guard.js";
import { Study } from "./js/study.js";

export class App {
  /** The one page object. site-actions.js and site.js use it. */
  static page = null;

  constructor(doc, storage, clock) {
    this.doc = doc;
    this.study = new Study(storage, clock);
    this.view = { situation: SITUATIONS[0].id, query: "" };
  }

  static start() {
    let storage = null;
    try {
      storage = window.localStorage;
    } catch (error) {
      storage = null;
    }
    App.page = new App(document, storage);
    App.page.bind();
    App.page.render();
    return App.page;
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
      this.clearMessage("quiz-message");
      this.el("quiz-from").value = result.quiz.from;
      this.renderQuiz();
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

  // ---- Drawing -----------------------------------------------------------------------

  clearMessage(id) {
    const element = this.el(id);
    if (element) {
      element.textContent = "";
    }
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
    item.append(text, button);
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
      result.className = `quiz-result ${answer.verdict}`;
      result.replaceChildren(
        this.make("p", "verdict", answer.verdictText),
        this.make("p", "yours", `You answered: ${answer.yourAnswer}`),
        japanese,
        this.make("p", "romaji", answer.correctAnswer.romaji),
        this.make("p", "meaning", answer.correctAnswer.meaning),
        this.make("p", "note", answer.correctAnswer.note),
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
      const japanese = this.make("span", "jp", entry.japanese);
      japanese.lang = "ja";
      text.append(japanese, this.make("span", "romaji", entry.romaji), this.make("span", "meaning", entry.meaning));
      const tally = this.make("span", "tally", entry.tries ? `${entry.correct}/${entry.tries}` : "new");
      const button = this.make("button", "ghost small", "Remove");
      button.type = "button";
      button.dataset.deckToggle = entry.id;
      button.setAttribute("aria-label", `Remove ${entry.romaji}`);
      item.append(text, tally, button);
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
      const result = this.showPhrases(query.trim() ? { query } : { situation: this.view.situation || SITUATIONS[0].id });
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
        this.el("reset-message").textContent = result.reason;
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
