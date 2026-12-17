# Hitokoto

**The Japanese you need, the moment you need it.**

Hitokoto (一言, "one word") is a small study site for travelers in Japan: 48 polite, everyday
phrases sorted by situation, a personal deck, and a quiz that grades what you type.

It is also an **open agentic website**, built to the
[Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) MVP Profile. Its tutor is a
two-agent network that runs in the visitor's browser, with the visitor's own model key, and acts
only through the same functions the page's buttons call.

## The idea: a language tutor that is not allowed to invent the language

A language model is a risky phrasebook. It will happily produce Japanese that is almost right,
and a traveler cannot tell. Hitokoto's answer is grounding, enforced in three places:

1. **The catalog is the only source.** The tutor finds phrases with `find_phrases`, which reads
   the same catalog the page shows. Its instructions forbid writing or translating Japanese
   itself.
2. **Tool results say what to do next.** When a search finds nothing, the result carries a
   `guidance` line: say there is no checked phrase, do not write one. After grading, the result
   carries a `nextStep` line: show the verdict before offering another card.
3. **The page checks the reply.** `js/guard.js` reads every tutor reply and compares the
   Japanese in it against the catalog. Anything that is not there gets a visible warning,
   "Not checked by Hitokoto", whatever the model claimed.

The third layer exists because the first two failed in testing. With a free model, the tutor
answered a request the catalog could not cover with three phrases of its own and called them
"the closest phrases from the catalog". Instructions alone are not a guarantee; the page's own
check does not depend on the model behaving.

## What the tutor can do

| Action | Effect | What it does |
| --- | --- | --- |
| `get_study_state` | read | Deck, progress, the open quiz card and the page's stated limits |
| `find_phrases` | read | Search the catalog by situation or words |
| `save_phrase` | write | Add a phrase to the deck |
| `unsave_phrase` | write | Take a phrase out of the deck (its answer history stays) |
| `start_quiz` | write | Open a card from the deck, a situation or everything |
| `check_answer` | write | Grade the visitor's answer; the site decides, not the model |
| `erase_study_record` | irreversible | Erase the deck and all progress, after a dialog |

- **Two agents.** `hitokoto_tutor` talks to the visitor. `record_keeper` is the only agent
  that holds the erase tool. It re-reads the state, and the erase carries the state's version,
  so a stale request is refused by the site.
- **The visitor confirms.** Erasing opens a dialog that shows exactly what would be removed.
  "Keep everything" sends nothing.
- **Grading is code.** Kana or romaji, Hepburn or Kunrei spellings, macrons and `wo` are
  accepted. An answer that only misses a long vowel counts as correct with a reminder.
- **For other sites.** `bridge/bridge-actions.js` shares the read-only `find_phrases` with any
  origin, so a travel, food or lodging site's assistant can ask for the right phrase. The
  network's peer policy is closed: Hitokoto does not call out to other sites.

## Privacy

There are no accounts and no server. The deck and the answers live in the browser's
`localStorage`. If the visitor uses the tutor, their messages and the page data it reads go to
the model provider they chose, and to nobody else. The key they enter is stored in their
browser and sent only to that provider.

## Run it

It is a static site. Any static host that serves the files with
`Access-Control-Allow-Origin: *` works.

To try the tutor, open **AI model settings** in the assistant panel and connect a provider.
The default router is Otari. Any OpenAI-compatible endpoint works: for example a free
OpenRouter key with the Provider URL `https://openrouter.ai/api/v1`.

Locally, with a checkout of the
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository next to this one:

```shell
# rebuild the published network after editing hitokoto.hocon or agent-manifest.json
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs hitokoto.hocon --manifest agent-manifest.json

# serve
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080

# tests (Node 22 or later)
node --test "tests/*.test.mjs"

# conformance
node ../agentic-web/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site --scripted-only
```

## Files

| Path | What it is |
| --- | --- |
| `js/phrases.js` | The catalog: 48 phrases in 6 situations |
| `js/study.js` | The rules: search, deck, quiz, grading, erase. No DOM |
| `js/guard.js` | The page's check on tutor replies |
| `script.js` | The page. Buttons and agent actions call the same methods |
| `site-actions.js` | The seven actions registered for the agents |
| `hitokoto.hocon` | The agent network, as written |
| `agent-manifest.json` | The site's manifest |
| `bridge/` | What other sites may call |
| `runtime/` | The reference runtime, copied unchanged from agentic-web |
| `hitokoto.network.json`, `agent-mcp.json`, `.well-known/` | Written by the build script |

## Limits

- 48 phrases. It is a phrasebook for a trip, not a course.
- Polite standard Japanese only. No audio.
- The catalog check works on kana and kanji. It cannot tell whether romaji in a reply is
  checked.
- How well the tutor follows its instructions depends on the model the visitor picks.

## License

Apache-2.0. See `LICENSE`. The `runtime/` folder and the build tooling come from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web), also
Apache-2.0.
