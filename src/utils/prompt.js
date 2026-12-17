import { QuestStateEnum } from "./enums";
import { lastCoveredIndex } from "./turns";

// The newest items whose text adds up to about numOfWords (the last item may go over), oldest first. Empty items are skipped.
const selectContext = (items, numOfWords, textOf = (t) => t.text) => {
  const picked = [];
  let wordCount = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const text = textOf(items[i]).trim();
    if (!text) continue;
    if (wordCount < numOfWords) {
      picked.unshift(items[i]);
      wordCount += text.split(/\s+/).length;
    } else {
      break;
    }
  }
  return picked;
};

const getContextMessages = (messages, numOfWords) =>
  selectContext(messages, numOfWords, (m) => m).map((m) => m.trim());

const getActiveQuestsText = (quests) => {
  return quests
  .filter(quest => quest.state === QuestStateEnum.ACTIVE && (quest.sample === undefined || !quest.sample))
  .map(quest => {
    const objectives = quest.objectives
      .map(objective => `${objective.text} - [${objective.state}]`)
      .join(", ");
    return `Quest: ${quest.name} (State: ${quest.state})
    Description: ${quest.description}
    Objectives: ${objectives}`;
  })
  .join("\n");
}

// Stop-gap until V2-S5: only Story Bytes are matched, by their legacyKeywords (the old trigger words). Characters and Locations
// reach the prompt in V2-S5 (Mentions layer); from then on legacyKeywords are shown but never matched.
const getTriggeredPlotPoints = (plotPoints, textToScan) => {
  return plotPoints
    .filter(plotPoint => plotPoint.type === "story_byte" && !plotPoint.sample && !plotPoint.archived)
    .filter(plotPoint => {
      let matchedTriggerCount = 0;
      for (const trigger of plotPoint.legacyKeywords ?? []) {
        const escapedTrigger = trigger.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const pattern = new RegExp(escapedTrigger, "ig"); // case-insensitive substring match
        const matches = textToScan.match(pattern);
        if (matches && matches.length >= 2) {
          return true;
        }
        if (matches && matches.length === 1) {
          matchedTriggerCount += 1;
        }
      }
      return matchedTriggerCount >= 2;
    });
}

const buildSummary = (summary) => {
  return summary.map((element, index) => `Chapter ${index + 1} - ${element.text}`).join('\n\n');
};

// turns: the transcript turns. Only their text goes into a prompt (the prompt content did not change with V2-S2a).
const buildSummaryPrompt = (summary, turns) => {
  return turns.slice(lastCoveredIndex(turns, summary) + 1).map((t) => t.text).join(" ");
};

// The hidden user line Continue sends when the player wrote nothing. It is never stored as a turn.
const CONTINUE_LINE = "Continue the story from where it left off.";
// Added to the rules when settings.replyLength is "short".
const SHORT_REPLY_RULE = "Keep the reply to a few paragraphs, and end it where the player can choose what to do next.";

// Chat messages for a story turn: one system message (rules, summary, quests, triggered plot points, day and time) and then the
// turns as user/assistant messages (the recent window by words, as before), ending with the player's input.
// When the last turn is the assistant's (Continue), every turn is history and CONTINUE_LINE is the last user message.
const buildChatMessages = (summary, turns, quests, plotPoints, gameState, settings = {}) => {
  const lastIndex = lastCoveredIndex(turns, summary);
  const continuing = turns[turns.length - 1].role === "assistant";
  const history = continuing ? turns : turns.slice(0, -1);
  const latestInput = continuing ? CONTINUE_LINE : turns[turns.length - 1].text.trim();
  const summaryText = summary.length > 0 ? buildSummary(summary) : "";
  const window = summaryText
    ? history.slice(lastIndex - 4)
    : history;
  const contextTurns = selectContext(window, summaryText ? 1500 : 2500);
  const activeQuestsText = getActiveQuestsText(quests);

  const textToScan = contextTurns.map((t) => t.text).join(" ") + "\n" + latestInput + "\n" + activeQuestsText;
  const plotPointText = getTriggeredPlotPoints(plotPoints, textToScan).map((plotPoint) => `- ${plotPoint.plot}`).join("\n");

  const system = [
    settings.systemInstructions,
    settings.replyLength === "short" && SHORT_REPLY_RULE,
    summaryText && `Previous story summary:\n${summaryText}`,
    activeQuestsText && `Active Quests:\n${activeQuestsText}`,
    plotPointText && `Relevant Context:\n${plotPointText}`,
    `Day and Time: ${[gameState.day, gameState.year && `Year ${gameState.year}`, gameState.timeOfDay].filter(Boolean).join(" - ")}`,
  ].filter(Boolean).join("\n\n");

  return [
    { role: "system", content: system },
    ...contextTurns.map((t) => ({ role: t.role, content: t.text.trim() })),
    { role: "user", content: latestInput },
  ];
};

export { buildChatMessages, CONTINUE_LINE, SHORT_REPLY_RULE, buildSummary, buildSummaryPrompt, getContextMessages, getTriggeredPlotPoints };
