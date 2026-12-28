// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
// Each action wraps a method of the page object, so the assistant and the page's own
// buttons share one set of rules. The rules themselves are in js/study.js.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStudyState());
    actions.register(SiteActions.findPhrases());
    actions.register(SiteActions.cuePhrase());
    actions.register(SiteActions.savePhrase());
    actions.register(SiteActions.removePhrase());
    actions.register(SiteActions.startQuiz());
    actions.register(SiteActions.checkAnswer());
    actions.register(SiteActions.eraseStudyRecord());
  }

  static phraseId(description) {
    // The ids are not listed here: every model call would carry the whole catalog four times.
    // The site refuses an id that is not in the catalog.
    return { type: "string", maxLength: 40, description };
  }

  static getStudyState() {
    return {
      name: "get_study_state",
      description: "Read this page now: today's date, the situations with their ids, the visitor's deck (without the Japanese of the phrase an open quiz card asks for), their progress, the open quiz card (question only), the last graded answer, the record's version, and the page's facts (how grading works, what is stored, what the site covers, links). It holds no phrases: use website_find_phrases for those. Call it before answering about the deck, progress or the quiz, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static findPhrases() {
    return {
      name: "find_phrases",
      description: "Search this site's phrase catalog and return up to 20 phrases, best match first, each with id, japanese, reading (kana), romaji, meaning and a usage note. Changes nothing. Call it before you give any Japanese: every Japanese word you write must come from its result. Send a query for what the visitor wants to say; a situation with it only reorders. A situation alone lists that situation: for when the visitor asks what the site has. Offer a phrase only when its meaning or note says what the visitor wants. If nothing matches, try one other word, then say the site has no phrase for that.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          situation: { type: "string", enum: App.page.situationIds(), description: "Where the visitor is: restaurant, train (also buses, taxis, directions), shopping, lodging (hotels, ryokan, baths), help (emergencies, lost things, health) or greetings (also thanks, apologies, meeting people)." },
          query: { type: "string", maxLength: 60, description: "What the visitor wants to say, in English: the key word or two, such as bill or platform, or their sentence. Or romaji or kana of the phrase." },
        },
      },
      execute: (args) => App.page.findPhrases(args),
    };
  }

  static cuePhrase() {
    return {
      name: "cue_phrase",
      description: "Let the visitor hear one catalog phrase: the page shows Listen and Slowly buttons for it at the top of the screen. Nothing plays until the visitor presses one, so ask them to press it and never say that it played. Their own device's Japanese voice reads the checked text. It is not a recording. Call it only when the visitor asks to hear a phrase, with an id from website_find_phrases. It returns the cued phrase, or ok false with a reason. It refuses the open quiz card, because hearing it would give the answer away. It changes no record, and it cannot hear the visitor or judge pronunciation.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: SiteActions.phraseId("Phrase id from website_find_phrases."),
        },
      },
      execute: (args) => App.page.cuePhrase(args),
    };
  }

  static savePhrase() {
    return {
      name: "save_phrase",
      description: "Save one phrase to the visitor's deck on this page. Call it only when the visitor asks to save, keep or study a phrase, with an id from website_find_phrases. Returns the saved phrase, the deck size and the new version, or ok false with a reason, such as already saved.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: SiteActions.phraseId("Phrase id from website_find_phrases.") },
      },
      execute: (args) => App.page.addToDeck(args.id),
    };
  }

  static removePhrase() {
    return {
      name: "unsave_phrase",
      description: "Take one phrase out of the visitor's deck. The visitor can save it again, and its recorded answers stay. Call it only when the visitor asks, with an id from the deck in website_get_study_state. Returns the deck size and the new version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: SiteActions.phraseId("Phrase id from the deck in website_get_study_state.") },
      },
      execute: (args) => App.page.removeFromDeck(args.id),
    };
  }

  static startQuiz() {
    return {
      name: "start_quiz",
      description: "Open the next quiz card in the page's Quiz panel: the least practised phrase of the chosen set. Call it only when the visitor asks to be quizzed or asks for the next card. It returns the question and the card's phraseId, never the answer: ask the visitor the question as it is and do not give hints from memory. It replaces an open card that was not answered.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["from"],
        properties: {
          from: { type: "string", enum: ["all", "deck", ...App.page.situationIds()], description: "The set to quiz: all, deck (the visitor's saved phrases) or a situation id." },
        },
      },
      execute: (args) => App.page.startQuiz(args),
    };
  }

  static checkAnswer() {
    return {
      name: "check_answer",
      description: "Grade the visitor's answer to the open quiz card and record it in their progress. Call it only when the visitor asks for it by answering the open card. The site grades, not you: pass the answer exactly as the visitor typed it, without fixing spelling. Results from earlier turns are not kept, so in the turn you call it, first call website_get_study_state and wait for its result: use quiz.phraseId from it. Returns the verdict (correct, close or wrong), the correct phrase with its note, and the progress. If no card is open, it refuses.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["phraseId", "answer"],
        properties: {
          phraseId: SiteActions.phraseId("quiz.phraseId from website_get_study_state in this turn."),
          answer: { type: "string", minLength: 1, maxLength: 120, description: "The visitor's answer, exactly as typed: romaji or kana." },
        },
      },
      execute: (args) => App.page.checkAnswer(args),
    };
  }

  static eraseStudyRecord() {
    return {
      name: "erase_study_record",
      description: "Erase the visitor's whole deck and every recorded answer in this browser. It cannot be undone, so call it only when the visitor clearly asks to erase, reset or start over. In the turn you call it, first call website_get_study_state and wait for its result: this needs its current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion. Returns what was erased.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: { type: "integer", minimum: 0, description: "The latest version in this turn: from website_get_study_state, or from a deck or quiz change made after that read." },
        },
      },
      execute: (args) => App.page.resetProgress(args),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
