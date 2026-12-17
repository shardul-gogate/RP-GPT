import { lastCoveredIndex } from "./turns";

// The story prompt is built by context.js (the context builder). This file builds the text for summary chapters.

const buildSummary = (summary) => {
  return summary.map((element, index) => `Chapter ${index + 1} - ${element.text}`).join('\n\n');
};

// turns: the transcript turns. Only their text goes into a prompt (the prompt content did not change with V2-S2a).
const buildSummaryPrompt = (summary, turns) => {
  return turns.slice(lastCoveredIndex(turns, summary) + 1).map((t) => t.text).join(" ");
};

export { buildSummary, buildSummaryPrompt };
