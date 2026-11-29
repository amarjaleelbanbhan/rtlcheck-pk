import { effectiveDir, selectorFor } from "../dom";
import { snippet } from "../sanitize";
import { countScripts, hasBidiControls } from "../script";
import type { FindingNode } from "../schema";
import { makeFinding, type CustomRule } from "./types";

const LATIN_WORD = /[A-Za-z][A-Za-z.\-]+/g;

/** PK-MIXED-001: text nodes mixing Arabic-script and Latin words without isolation. */
export const mixedScript: CustomRule = ({ text }) => {
  const flagged: FindingNode[] = [];
  let mixedNodes = 0;
  let isolatedNodes = 0;
  for (const item of text) {
    const c = countScripts(item.text);
    if (c.arabicLetters < 2) continue;
    const latinWords = item.text.match(LATIN_WORD);
    if (!latinWords) continue;
    mixedNodes++;
    if (hasBidiControls(item.text)) {
      isolatedNodes++;
      continue;
    }
    const dir = effectiveDir(item.parent);
    flagged.push({
      selector: selectorFor(item.parent),
      summary: `Base direction ${dir}. Latin run(s) ${latinWords
        .slice(0, 3)
        .map((w) => `"${snippet(w, 24)}"`)
        .join(", ")} share a text node with Arabic-script text: "${snippet(item.text)}"`,
    });
  }

  if (mixedNodes === 0) {
    return [
      makeFinding({
        ruleId: "PK-MIXED-001",
        status: "not_assessed",
        title: "No mixed Arabic-script / Latin text nodes found",
        evidence: [
          "No single text node contained both Arabic-script and Latin words. Text already split into isolated elements (<bdi>, [dir]) is not flagged.",
        ],
      }),
    ];
  }
  if (flagged.length === 0) {
    return [
      makeFinding({
        ruleId: "PK-MIXED-001",
        status: "passed",
        title: "Mixed-direction text uses bidi controls",
        evidence: [`${isolatedNodes} mixed text node(s) contain Unicode bidi isolates/marks.`],
      }),
    ];
  }
  return [
    makeFinding({
      ruleId: "PK-MIXED-001",
      status: "manual",
      title: `${flagged.length} mixed-direction text run(s) without isolation`,
      nodes: flagged,
      nodeCount: flagged.length,
      evidence: [
        `${flagged.length} text node(s) mix Arabic-script and Latin words with no <bdi>, dir attribute or Unicode isolate around the embedded run. Visual check needed: many render correctly.`,
      ],
    }),
  ];
};
