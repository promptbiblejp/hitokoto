// Measures the phrase search against what travelers ask for.
//
//   node tools/search-check/check.mjs            prints the result and writes result.json
//   node tools/search-check/check.mjs --print    prints only
//
// Each need in wikivoyage-needs.json is typed into the search as it is, the way a visitor
// types into the page's search box, and the phrases that come back are compared with the
// phrase a tutor would give. Nothing here calls a model.
import fs from "node:fs";
import { Study } from "../../js/study.js";

export class SearchCheck {
  static HERE = new URL("./", import.meta.url);

  static needs() {
    return JSON.parse(fs.readFileSync(new URL("wikivoyage-needs.json", SearchCheck.HERE), "utf8")).needs;
  }

  /** What a visitor types: the need without its blanks and punctuation. */
  static typed(need) {
    return need.replace(/[_.?!,()\[\]/…]+/g, " ").replace(/\s+/g, " ").trim().slice(0, Study.MAX_QUERY);
  }

  static measure() {
    const study = new Study(null);
    const rows = SearchCheck.needs().map((need) => {
      const found = study.findPhrases({ query: SearchCheck.typed(need.need) }).phrases.map((phrase) => phrase.id);
      const place = need.answer.length ? found.findIndex((id) => need.answer.includes(id)) : -1;
      return { n: need.n, need: need.need, answer: need.answer, found, place };
    });
    const answerable = rows.filter((row) => row.answer.length);
    const others = rows.filter((row) => !row.answer.length);
    return {
      needs: rows.length,
      answerable: answerable.length,
      found: answerable.filter((row) => row.place >= 0).length,
      foundFirst: answerable.filter((row) => row.place === 0).length,
      missed: answerable.filter((row) => row.place < 0).map((row) => row.need),
      notInCatalog: others.length,
      nothingShown: others.filter((row) => row.found.length === 0).length,
      somethingShown: others.filter((row) => row.found.length > 0).length,
      rows,
    };
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const { rows, ...totals } = SearchCheck.measure();
  console.log(JSON.stringify(totals, null, 2));
  if (!process.argv.includes("--print")) {
    fs.writeFileSync(new URL("result.json", SearchCheck.HERE), `${JSON.stringify({ ...totals, shown: rows.filter((row) => row.found.length).map(({ n, need, found }) => ({ n, need, found })) }, null, 1)}\n`);
  }
}
