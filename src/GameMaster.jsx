import { useState, useEffect, useCallback, useRef } from "react";
import UserInput from "./components/UserInput";
import Canvas from "./components/Canvas";
import { useGameProgress } from "./hooks/useGameProgress";
import { useGameState } from "./hooks/useGameState";
import { useQuests } from "./hooks/useQuests";
import { usePlotPoints } from "./hooks/usePlotPoints";
import { useFullSave } from "./hooks/useFullSave";
import { useSummary } from "./hooks/useSummary";
import TopAppBar from "./components/TopAppBar";
import { useSmallModal } from "./hooks/useSmallModal";
import { useLargeModal } from "./hooks/useLargeModal";
import SavedGamesModal from "./components/SavedGamesModal";
import PlotPointsModal from "./components/PlotPointsModal";
import { LargeModalTypeEnum } from "./utils/enums";
import QuestsModal from "./components/QuestsModal";
import SettingsModal from "./components/SettingsModal";
import { useOllama } from "./hooks/useOllama";
import { useOllamaStatus } from "./hooks/useOllamaStatus";
import OllamaBanner from "./components/OllamaBanner";
import { useSettings } from "./hooks/useSettings";
import { buildGamePrompt, buildSummary, buildSummaryPrompt } from "./utils/prompt";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import LoadingIndicator from "./components/LoadingIndicator";
import SummaryModal from "./components/SummaryModal";

export default function GameMaster() {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessagesState] = useState([]);
  // Always the latest transcript, so the autosave after a generation does not wait for a render.
  const messagesRef = useRef([]);
  const setMessages = useCallback((update) => {
    const next = typeof update === "function" ? update(messagesRef.current) : update;
    messagesRef.current = next;
    setMessagesState(next);
  }, []);
  const [latestSummary, setLatestSummary] = useState("");

  // Bumped when a load starts; results of older generations/summaries are dropped.
  const generationRef = useRef(0);
  const summaryRunRef = useRef(0);

  const refetchMessages = useCallback(
    () => api.get(ApiPaths.Api_Progress).then((data) => setMessages(data)).catch(() => {}),
    [setMessages]
  );
  useEffect(() => { refetchMessages(); }, [refetchMessages]);

  const { gameState, updateGameState, refetch: refetchGameState } = useGameState();  
  const { plotPoints, addPlotPoint, updatePlotPoint, deletePlotPoint, refetch: refetchPlotPoints } = usePlotPoints();
  const { quests, addNewQuest, updateQuest, deleteQuest, refetch: refetchQuests } = useQuests();
  const { saveHistory } = useGameProgress();
  const ollamaStatus = useOllamaStatus();
  // A failed generation re-checks Ollama, so the banner appears if it is the cause.
  const { models, generateStream, loading, stopGeneration } = useOllama({
    reachable: ollamaStatus.reachable,
    onGenerateError: ollamaStatus.recheck,
  });
  const { settings, saveSettings, refetch: refetchSettings } = useSettings(models);
  const { summary, saveSummary, generateSummary, refetch: refetchSummary } = useSummary();
  // shortcut: the six refetches run in parallel and each swallows its own failure (api toasts it),
  // so one failing GET leaves that resource stale. Upgrade if partial refresh needs a visible state.
  const { saveFullGame, loadGame, listGames, renameGame, deleteGame } = useFullSave(() => {
    setLatestSummary("");
    refetchGameState();
    refetchPlotPoints();
    refetchQuests();
    refetchSummary();
    refetchSettings();
    refetchMessages();
  });

  // Stop any running generation or summary before the load, so late output cannot land in the loaded game.
  // If the load then fails, the stopped generation or summary stays stopped.
  const loadGameSafely = (gameName) => {
    generationRef.current++;
    summaryRunRef.current++;
    if (loading) stopGeneration();
    return loadGame(gameName);
  };

  const {
    isSmallModalOpen,
    smallModalTypeEnum,
    handleSave: handleSaveSmallModal,
    handleCancel: handleCancelSmallModal,
    openModal: openSmallModal
  } = useSmallModal(saveFullGame, loadGameSafely);

  const {
    isLargeModalOpen,
    largeModalTypeEnum,
    openModal: openLargeModal,
    closeModal: closeLargeModal
  } = useLargeModal();

  const eraseLastMessage = () => setMessages(m => m.slice(0, -1));

  const handleStream = (data) => {
    setMessages((prev) => {
      if (prev.length === 0) return prev;
      const newMessages = [...prev];
      newMessages[newMessages.length - 1] += data;
      return newMessages;
    });
  }

  const startGeneration = (builtPrompt) => {
    const id = ++generationRef.current;
    generateStream(builtPrompt, settings, (data) => {
      if (id === generationRef.current) handleStream(data);
    }).then((ok) => {
      // Autosave the transcript once a generation has finished or been stopped. Skip a failed one (its text is
      // only an error line) and a stale one (a Load or a newer generation took over).
      if (ok && id === generationRef.current) saveHistory(messagesRef.current);
    });
  };
  
  const handleSend = () => {
    if (!prompt) return;
    const newMessages = [...messages, prompt, ""];
    setMessages(newMessages);
    setPrompt("");
    const builtPrompt = buildGamePrompt(summary, [...messages, prompt], quests, plotPoints, gameState);
    startGeneration(builtPrompt);
  }

  const handleRetry = () => {
    const newMessages = messages.slice(0, -1);
    setMessages([...newMessages, ""]);
    const builtPrompt = buildGamePrompt(summary, newMessages, quests, plotPoints, gameState);
    startGeneration(builtPrompt);
  };

  const handleContinue = () => {
    const newMessages = [...messages, ""];
    setMessages(newMessages);
    const builtPrompt = buildGamePrompt(summary, messages, quests, plotPoints, gameState)
    startGeneration(builtPrompt);
  };

  const handleSaveSummary = () => {
    const newSummary = [...summary, {lastIndex: messages.length - 1, text: latestSummary}]
    saveSummary(newSummary)
    setLatestSummary("")
  }

  const handleGenerateSummary = () => {
    const id = ++summaryRunRef.current;
    generateSummary(buildSummaryPrompt(summary, messages), settings, (data) => {
      if (id === summaryRunRef.current) setLatestSummary(data);
    })
  }

  return (
    <>
      <div className="game-master">
        <OllamaBanner {...ollamaStatus} onRetry={ollamaStatus.recheck} />
        <TopAppBar
          saveHistory={() => saveHistory(messages)}
          openSmallModal={openSmallModal}
          openLargeModal={openLargeModal}
        />
        <Canvas
          messages={messages}
          onEditMessage={(index, newValue) => {
            setMessages((prev) =>
              prev.map((m, i) => (i === index ? newValue : m))
            );
          }}
        />
        {
          loading ?
          <LoadingIndicator onStop={stopGeneration} />
          :
          <UserInput
            value={prompt}
            onChange={setPrompt}
            placeholder="Describe your action or dialogue . . ."
            onSend={handleSend}
            eraseLastMessage={eraseLastMessage}
            retry={handleRetry}
            continueChat={handleContinue}
            gameState={gameState}
            updateGameState={updateGameState}
          />
        }
      </div>
      {isSmallModalOpen && <SavedGamesModal smallModalTypeEnum={smallModalTypeEnum} listGames={listGames} renameGame={renameGame} deleteGame={deleteGame} onConfirm={handleSaveSmallModal} onCancel={handleCancelSmallModal} />}
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.PLOT_POINTS &&
        <PlotPointsModal
          closeModal={closeLargeModal}
          plotPoints={plotPoints}
          addPlotPoint={addPlotPoint}
          updatePlotPoint={updatePlotPoint}
          deletePlotPoint={deletePlotPoint}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.QUESTS &&
        <QuestsModal
          closeModal={closeLargeModal}
          quests={quests}
          addNewQuest={addNewQuest}
          updateQuest={updateQuest}
          deleteQuests={deleteQuest}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.SETTINGS &&
        <SettingsModal
          settings={settings}
          saveSettings={saveSettings}
          ollamaModels={models}
          closeModal={closeLargeModal}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.SUMMARIZE &&
        <SummaryModal
          summary={buildSummary(summary)}
          latestSummary={latestSummary}
          saveSummary={handleSaveSummary}
          generateNewSummary={handleGenerateSummary}
          closeModal={closeLargeModal}
        />
      }
    </>
  );
}