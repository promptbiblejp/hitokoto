// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// It imports the site's rules and data only: js/study.js touches no page when it loads.
import { Study } from "../js/study.js";

/**
 * Shares the phrase search with the sites that call this network.
 *
 * A travel, food or lodging site's assistant asks for the phrase its visitor needs. The
 * search runs here, in a hidden frame on this site's origin, with this site's own code on
 * a fresh store. It cannot see anyone's deck, answers or progress.
 */
class BridgeActions {
  /**
   * Every site on the web. The search returns only what the public page shows: the
   * phrases, their readings, meanings and notes.
   */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.findPhrasesAction());
  }

  static findPhrasesAction() {
    return {
      // The page's own action has the same name and input, so the network's
      // instructions fit both.
      name: "find_phrases",
      description: "Search this site's phrase catalog and return up to 12 phrases, each with id, japanese, reading (kana), romaji, meaning and a usage note. Changes nothing. Give a situation, a query, or both. Call it before you give any Japanese: every Japanese word you write must come from its result. If nothing matches, try one broader query or the situation alone, then say the site has no phrase for that.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          situation: { type: "string", enum: Study.situationIds(), description: "Where the visitor is: restaurant, train (also buses, taxis, directions), shopping, lodging (hotels, ryokan, baths), help (emergencies, lost things, health) or greetings (also thanks, apologies, meeting people)." },
          query: { type: "string", maxLength: 60, description: "English words from the meaning or note, such as bill or platform, or romaji or kana of the phrase. One or two words work best." },
        },
      },
      execute: BridgeActions.findPhrases,
    };
  }

  /**
   * Run the site's own search on a fresh store, as a fresh page would.
   *
   * :param args: The validated arguments with situation and query.
   * :return: The matches, without the deck marks that belong to one visitor.
   */
  static findPhrases(args) {
    const result = new Study(null).findPhrases(args);
    if (!result.ok) {
      return result;
    }
    return {
      ...result,
      phrases: result.phrases.map(({ inDeck, ...phrase }) => phrase),
      page: new URL("../index.html", import.meta.url).href,
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
