/**
 * Published questionnaires used by the human panel, unchanged.
 * VisAWI-S: Moshagen and Thielsch (2013), short Visual Aesthetics of Websites Inventory, 4 statements, 7-point agreement.
 * UEQ-S: Schrepp, Hinderks and Thomaschewski (2017), short User Experience Questionnaire, 8 word pairs, 7 points.
 */
export type Item =
  | { key: string; instrument: "visawi-s"; facet: string; statement: string }
  | { key: string; instrument: "ueq-s"; scale: "pragmatic" | "hedonic"; left: string; right: string };

export const ITEMS: Item[] = [
  { key: "visawi-simplicity", instrument: "visawi-s", facet: "Simplicity", statement: "Everything goes together on this site." },
  { key: "visawi-diversity", instrument: "visawi-s", facet: "Diversity", statement: "The layout is inventive." },
  { key: "visawi-colorfulness", instrument: "visawi-s", facet: "Colourfulness", statement: "The colour composition is attractive." },
  { key: "visawi-craftsmanship", instrument: "visawi-s", facet: "Craftsmanship", statement: "The layout appears professionally designed." },
  { key: "ueq-supportive", instrument: "ueq-s", scale: "pragmatic", left: "obstructive", right: "supportive" },
  { key: "ueq-easy", instrument: "ueq-s", scale: "pragmatic", left: "complicated", right: "easy" },
  { key: "ueq-efficient", instrument: "ueq-s", scale: "pragmatic", left: "inefficient", right: "efficient" },
  { key: "ueq-clear", instrument: "ueq-s", scale: "pragmatic", left: "confusing", right: "clear" },
  { key: "ueq-exciting", instrument: "ueq-s", scale: "hedonic", left: "boring", right: "exciting" },
  { key: "ueq-interesting", instrument: "ueq-s", scale: "hedonic", left: "not interesting", right: "interesting" },
  { key: "ueq-inventive", instrument: "ueq-s", scale: "hedonic", left: "conventional", right: "inventive" },
  { key: "ueq-leading-edge", instrument: "ueq-s", scale: "hedonic", left: "usual", right: "leading edge" },
];

export const AGREEMENT = ["Strongly disagree", "Disagree", "Somewhat disagree", "Neutral", "Somewhat agree", "Agree", "Strongly agree"];

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

/** Scale scores for one rater: VisAWI-S as the mean of 1-7 answers, UEQ-S scales as means on -3..+3 (answer minus 4). */
export function scaleScores(answers: Record<string, number>) {
  const pick = (filter: (item: Item) => boolean) => ITEMS.filter(filter).map((item) => answers[item.key]).filter((v): v is number => typeof v === "number");
  return {
    visawi: mean(pick((i) => i.instrument === "visawi-s")),
    pragmatic: mean(pick((i) => i.instrument === "ueq-s" && i.scale === "pragmatic").map((v) => v - 4)),
    hedonic: mean(pick((i) => i.instrument === "ueq-s" && i.scale === "hedonic").map((v) => v - 4)),
  };
}
