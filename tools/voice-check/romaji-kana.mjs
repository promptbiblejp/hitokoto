// Turns the catalog's romaji (Hepburn, long vowels written out) into katakana, one word at
// a time. A speech engine reads such katakana sound by sound, so its reading is a
// reference that does not depend on how the engine parses kanji or particles.
const SYLLABLES = new Map(Object.entries({
  kya: "キャ", kyu: "キュ", kyo: "キョ", gya: "ギャ", gyu: "ギュ", gyo: "ギョ",
  sha: "シャ", shu: "シュ", sho: "ショ", shi: "シ", che: "チェ", cha: "チャ", chu: "チュ", cho: "チョ", chi: "チ",
  ja: "ジャ", ju: "ジュ", jo: "ジョ", ji: "ジ", tsu: "ツ",
  nya: "ニャ", nyu: "ニュ", nyo: "ニョ", hya: "ヒャ", hyu: "ヒュ", hyo: "ヒョ",
  bya: "ビャ", byu: "ビュ", byo: "ビョ", pya: "ピャ", pyu: "ピュ", pyo: "ピョ",
  mya: "ミャ", myu: "ミュ", myo: "ミョ", rya: "リャ", ryu: "リュ", ryo: "リョ",
  fa: "ファ", fi: "フィ", fe: "フェ", fo: "フォ", fu: "フ",
  ka: "カ", ki: "キ", ku: "ク", ke: "ケ", ko: "コ", ga: "ガ", gi: "ギ", gu: "グ", ge: "ゲ", go: "ゴ",
  sa: "サ", su: "ス", se: "セ", so: "ソ", za: "ザ", zu: "ズ", ze: "ゼ", zo: "ゾ",
  ta: "タ", te: "テ", to: "ト", da: "ダ", de: "デ", do: "ド",
  na: "ナ", ni: "ニ", nu: "ヌ", ne: "ネ", no: "ノ",
  ha: "ハ", hi: "ヒ", he: "ヘ", ho: "ホ", ba: "バ", bi: "ビ", bu: "ブ", be: "ベ", bo: "ボ",
  pa: "パ", pi: "ピ", pu: "プ", pe: "ペ", po: "ポ",
  ma: "マ", mi: "ミ", mu: "ム", me: "メ", mo: "モ", ya: "ヤ", yu: "ユ", yo: "ヨ",
  ra: "ラ", ri: "リ", ru: "ル", re: "レ", ro: "ロ", wa: "ワ",
  a: "ア", i: "イ", u: "ウ", e: "エ", o: "オ",
}));
const VOWELS = "aiueo";

export class RomajiKana {
  /**
   * :param word: One romaji word, lower case, letters only.
   * :return: Its katakana.
   */
  static word(word) {
    let out = "";
    let at = 0;
    while (at < word.length) {
      const rest = word.slice(at);
      // A doubled consonant is a small tsu, except nn, which is the syllabic n.
      if (rest.length >= 2 && rest[0] === rest[1] && !VOWELS.includes(rest[0]) && rest[0] !== "n") {
        out += "ッ";
        at += 1;
        continue;
      }
      let matched = false;
      for (const length of [3, 2, 1]) {
        const kana = SYLLABLES.get(rest.slice(0, length));
        if (kana) {
          out += kana;
          at += length;
          matched = true;
          break;
        }
      }
      if (matched) {
        continue;
      }
      if (rest[0] === "n") {
        out += "ン";
        at += 1;
        continue;
      }
      throw new Error(`Cannot read "${rest}" in the romaji word "${word}".`);
    }
    return out;
  }

  /**
   * :param romaji: A phrase's romaji, words separated by spaces.
   * :return: Katakana words separated by spaces.
   */
  static phrase(romaji) {
    return romaji.toLowerCase().split(/\s+/).filter(Boolean).map((word) => RomajiKana.word(word.replace(/[^a-z]/g, ""))).join(" ");
  }
}
