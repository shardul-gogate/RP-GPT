import { QuestStateEnum } from "./enums";
import { lastCoveredIndex } from "./turns";

const getContextMessages = (messages, numOfWords) => {
  const contextMessagesList = [];
  let wordCount = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i].trim();
    if (!message) continue;

    const words = message.split(/\s+/);
    const messageWordCount = words.length;

    if (wordCount < numOfWords) {
      contextMessagesList.unshift(message);
      wordCount += messageWordCount;
    } else {
      break;
    }
  }
  return contextMessagesList;
}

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

const buildGamePrompt = (summary, turns, quests, plotPoints, gameState) => {
  const messages = turns.map((t) => t.text);
  const lastIndex = lastCoveredIndex(turns, summary);
  let summaryText = "";
  if (summary.length > 0) {
    summaryText = buildSummary(summary);
  }
  const contextMessages = summaryText
    ? getContextMessages(messages.slice(lastIndex - 4, -1), 1500).join(" ")
    : getContextMessages(messages.slice(0, -1), 2500).join(" ");
  const latestInput = messages.slice(-1)[0].trim();
  const activeQuestsText = getActiveQuestsText(quests);

  const textToScan = contextMessages + "\n" + latestInput + "\n" + activeQuestsText;
  const triggeredPlotPoints = getTriggeredPlotPoints(plotPoints, textToScan);
  const plotPointText = triggeredPlotPoints.map(plotPoint => `- ${plotPoint.plot}`).join("\n");

  const sections = [
    summaryText && `Previous story summary:\n${summaryText}`,
    activeQuestsText && `Active Quests:\n${activeQuestsText}`,
    plotPointText && `Relevant Context:\n${plotPointText}`,
    `Day and Time: ${[gameState.day, gameState.year && `Year ${gameState.year}`, gameState.timeOfDay].filter(Boolean).join(" - ")}`,
    contextMessages && `Story:\n${contextMessages}`,
    `Prompt: ${latestInput}`,
  ].filter(Boolean);

  const prompt = sections.join("\n\n");
  return prompt;
}

export { buildGamePrompt, buildSummary, buildSummaryPrompt, getContextMessages, getTriggeredPlotPoints };
