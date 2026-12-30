# voice-check

Measures how a PC's Japanese voices read each phrase of the catalog. It plays nothing.

## Why

Listen hands a phrase to the voice the visitor's device already has. A voice reads kana well,
but it has to guess how a kanji is read and where a particle starts, and it sometimes guesses
wrong. 袋はいりません, "I don't need a bag", came out as *fukuro hairimasen*, "the bag does not
go in". The page cannot hear that. This check can.

## What it measures

For each phrase, each Japanese voice reads up to three texts into memory:

| Text | What it is |
| --- | --- |
| `reference` | Katakana made from the phrase's romaji by `romaji-kana.mjs`. A voice reads such katakana sound by sound, so this reading does not depend on how it parses kanji. |
| `say` | What the page hands to the voice: the phrase's `say` text when it has one, else the phrase. |
| `written` | The phrase as the page shows it, when `say` differs from it. |

Windows' speech engine reports the sounds of what it reads. `windows-voices.ps1` collects them,
and `check.mjs` compares the three reports after it removes the engine's marks for pauses and
pitch. `say` must read as `reference` on every voice. `written` shows why a `say` text exists.

## Run it

On Windows with a Japanese voice installed (Settings > Time & language > Speech), from the site
folder:

```shell
node tools/voice-check/check.mjs
```

It takes about half a minute and writes `windows-voices.json`. When a voice misreads a phrase's
voice text, it names the phrase and exits with 1: give that phrase a `say` text in
`js/phrases.js` and run it again.

To see only which Japanese voices the PC has:

```shell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/voice-check/windows-voices.ps1
```

## The stored result

`windows-voices.json` is the measurement of 2026-12-28 on Windows 10.0.26300, with five voices:
Ayumi, Haruka, Ichiro and Sayaka, which are the four a Chromium browser lists on that PC, and
the older Haruka Desktop.

- With the voice texts, 100 of 100 phrases read as their romaji on all five voices.
- As written, all five voices misread the same six phrases:

| Phrase | Written | The voices said | The phrase is |
| --- | --- | --- | --- |
| `nanbansen` | 何番線ですか | nani-bansen desu ka | nan-bansen desu ka |
| `fukuro` | 袋はいりません | fukuro hairimasen | fukuro wa irimasen |
| `betsubetsu` | 別々に包んでください | betsubetsu ni kurunde kudasai | betsubetsu ni tsutsunde kudasai |
| `dokoyuki` | この電車はどこ行きですか | ... doko iki desu ka | ... doko yuki desu ka |
| `okoshite` | 七時に起こしてください | nanaji ni okoshite kudasai | shichiji ni okoshite kudasai |
| `kusuri` | 風邪薬はありますか | kaze kusuri wa arimasu ka | kazegusuri wa arimasu ka |

`tests/voice.test.mjs` holds the catalog to this file. It fails when the list of phrases, a
romaji, a written form or a voice text differs from what was measured, and when a stored
reading of a voice text differs from its reference. So a phrase cannot change, or gain or lose
a `say` text, without being measured again.

## Limits

- It compares sounds, not melody. Pitch accent is not checked.
- It measures Windows voices only. The voices of Apple and Android devices, and online voices,
  are not measured.
- It asks Windows' speech engine directly. A browser hands the same text to that engine with
  its own speed and pitch settings, and the check does not go through a browser.
- The engine reports a few sounds, such as ji, sha, che, cho and fa, with one placeholder, `?`.
  Fifteen phrases have them. There the check still compares every other sound, but it cannot
  tell those sounds from each other.
- The reference comes from the romaji. The check finds a voice that disagrees with the catalog,
  not a mistake in the catalog.
