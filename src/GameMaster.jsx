import { useState, useEffect, useCallback, useRef } from "react";
import UserInput from "./components/UserInput";
import Canvas from "./components/Canvas";
import { useGameProgress } from "./hooks/useGameProgress";
import { useGameState } from "./hooks/useGameState";
import { useChangeLog } from "./hooks/useChangeLog";
import ChangesModal from "./components/ChangesModal";
import { useQuests } from "./hooks/useQuests";
import { usePlotPoints } from "./hooks/usePlotPoints";
import { useFullSave } from "./hooks/useFullSave";
import { useSummary } from "./hooks/useSummary";
import TopAppBar from "./components/TopAppBar";
import { SceneHeader } from "./components/ui/SceneHeader";
import StoryLayout, { useIsPhone } from "./components/StoryLayout";
import { useSmallModal } from "./hooks/useSmallModal";
import { useLargeModal } from "./hooks/useLargeModal";
import SavedGamesModal from "./components/SavedGamesModal";
import PlotPointsModal from "./components/PlotPointsModal";
import { LargeModalTypeEnum } from "./utils/enums";
import QuestsModal from "./components/QuestsModal";
import GameStateModal from "./components/GameStateModal";
import { WorldPanel, LocationChip } from "./components/WorldPanel";
import SettingsModal from "./components/SettingsModal";
import { useOllama } from "./hooks/useOllama";
import { useOllamaStatus } from "./hooks/useOllamaStatus";
import OllamaBanner from "./components/OllamaBanner";
import { useSettings } from "./hooks/useSettings";
import { buildContext } from "./utils/context";
import PromptPreviewModal from "./components/PromptPreviewModal";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import LoadingIndicator from "./components/LoadingIndicator";
import SummaryModal from "./components/SummaryModal";
import SummaryBanner from "./components/SummaryBanner";
import { useSummaryDraft } from "./hooks/useSummaryDraft";
import { worldProposalsOnly, planDraft, pickMergeRun, nextAutoSummary, pendingSummary } from "./utils/summary";
import ReviewModal from "./components/ReviewModal";
import ProposalCards from "./components/ProposalCards";
import { PendingChip, WorldUpdateChip } from "./components/WorldChips";
import { useProposals } from "./hooks/useProposals";
import { useWorldUpdate } from "./hooks/useWorldUpdate";
import { pendingCount, appliedEntriesOfTurn } from "./utils/proposals";
import { sceneProps } from "./utils/scene";
import toast from "react-hot-toast";
import { setSavedTheme } from "./utils/theme";
import { makeTurn, appendToTurn, editTurn, removeTurn, moveChaptersBack } from "./utils/turns";

export default function GameMaster() {
  const phone = useIsPhone(); // on a phone the scene header already shows the place and time, and the top bar has Game state: no location chip
  const [prompt, setPrompt] = useState("");
  const [loadBusy, setLoadBusy] = useState(false);
  const [turns, setTurnsState] = useState([]);
  // Always the latest transcript, so the autosave after a generation does not wait for a render.
  const turnsRef = useRef([]);
  const setTurns = useCallback((update) => {
    const next = typeof update === "function" ? update(turnsRef.current) : update;
    turnsRef.current = next;
    setTurnsState(next);
  }, []);

  // Bumped when a load starts; results of older generations/summaries are dropped.
  const generationRef = useRef(0);
  // True from the moment Retry removes a reply until it has started the new one (or given up): Retry and Continue do nothing meanwhile.
  const retryingRef = useRef(false);
  const [retrying, setRetrying] = useState(false); // the same flag as a state, so the Summary buttons can be off during a retry
  const erasingRef = useRef(false); // an erase is writing its chapter move: a second click waits

  const refetchMessages = useCallback(
    () => api.get(ApiPaths.Api_Progress).then((data) => setTurns(data.turns)).catch(() => {}),
    [setTurns]
  );
  useEffect(() => { refetchMessages(); }, [refetchMessages]);

  const { gameState, status: gameStateStatus, refreshFailed: gameStateRefreshFailed, saveGameState, setGameState, refetch: refetchGameState } = useGameState();
  const { plotPoints, savePlotPoint, setPlotPointArchived, archiveAndClear, refetch: refetchPlotPoints } = usePlotPoints({ onGameState: setGameState, refetchGameState });
  const { quests, saveQuest, deleteQuest, refetch: refetchQuests } = useQuests();
  const { saveHistory } = useGameProgress();
  // An undo changes plot points, game state and quests: refetch all three.
  const { entries: changeEntries, status: changesStatus, refetch: refetchChanges, undo: undoChange } = useChangeLog(() => {
    refetchGameState();
    refetchPlotPoints();
    refetchQuests();
  });
  // The AI only proposes (V2_PLAN §1.1): proposals.json is read here, and a change is written only by Accept.
  // Accept checks that the proposal's turn is still in the story; after a write the editors, the world panel and the log refetch.
  const getTurns = useCallback(() => turnsRef.current, []);
  const turnIds = useCallback(() => new Set(turnsRef.current.map((t) => t.id)), []);
  const {
    proposals, status: proposalsStatus, busy: proposalsBusy, refetch: refetchProposals,
    accept: acceptProposal, acceptAll: acceptAllProposals, decline: declineProposal, discardTurn: discardProposalsOfTurn,
  } = useProposals({
    turnIds,
    onAccepted: () => {
      refetchGameState();
      refetchPlotPoints();
      refetchQuests();
      refetchChanges();
      refetchSummary();
    },
  });
  useEffect(() => { refetchProposals(); }, [refetchProposals]);
  const world = useWorldUpdate({ getTurns, onProposals: refetchProposals });
  // The summary draft or merge (V2-S9): one at a time, on summaryModel, never while a world update runs (the server checks too).
  const summaryDraft = useSummaryDraft({ getTurns, onProposals: refetchProposals });
  const ollamaStatus = useOllamaStatus();
  // A failed generation re-checks Ollama, so the banner appears if it is the cause.
  const { models, generateChat, loading, stopGeneration } = useOllama({
    reachable: ollamaStatus.reachable,
    onGenerateError: ollamaStatus.recheck,
  });
  const { settings, saveSettings, refetch: refetchSettings } = useSettings(models);
  // The saved theme (V2-S13) is applied once the settings arrive and again when it changes; no theme means Storybook.
  const settingsLoaded = settings !== null;
  const savedTheme = settings?.theme;
  useEffect(() => { if (settingsLoaded) setSavedTheme(savedTheme); }, [settingsLoaded, savedTheme]);
  // The worldUpdates mode as the last render saw it; absent means manual (V2-S7).
  const worldMode = settings?.worldUpdates ?? "manual";
  const worldModeRef = useRef(worldMode);
  worldModeRef.current = worldMode;
  const { summary, editChapter, moveEnds, refetch: refetchSummary } = useSummary({ onChanged: () => refetchChanges() });
  // The last render's copies, for code that runs after an await (Retry builds its prompt after the undo wait).
  const latest = useRef({});
  latest.current = { settings, summary, plotPoints, gameState, quests };
  // shortcut: the six refetches run in parallel and each swallows its own failure (api toasts it),
  // so one failing GET leaves that resource stale. Upgrade if partial refresh needs a visible state.
  const { saveFullGame, loadGame, listGames, renameGame, deleteGame } = useFullSave(() => {
    refetchGameState();
    refetchPlotPoints();
    refetchQuests();
    refetchSummary();
    // The summary check waits for the loaded story: it must not plan a draft from the old transcript.
    Promise.all([refetchSettings(), refetchMessages(), refetchProposals()]).finally(() => setLoadBusy(false));
  });

  // Stop any running generation or summary before the load, so late output cannot land in the loaded game.
  // If the load then fails, the stopped generation or summary stays stopped.
  const loadGameSafely = (gameName) => {
    const retrying = retryingRef.current;
    generationRef.current++;
    setLoadBusy(true);
    // A running summary draft is cancelled too; the server drops a result that arrives after the load.
    summaryDraft.cancel();
    autoSummaryKey.current = "";
    // A running world update is cancelled too; the server drops a result that arrives after the load.
    world.reset();
    if (loading) stopGeneration();
    return loadGame(gameName).then((ok) => {
      if (ok === false) setLoadBusy(false);
      // The load bumped the counter, so a retry waiting on its undo gives up and its reply is already out of the transcript.
      if (ok === false && retrying) toast.error("The load failed. The reply you were retrying was removed; press Continue to ask for a new one.");
      return ok;
    });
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

  // Archiving the current location or a present character asks first and clears the pointer in the same write.
  const archivePlotPoint = (id, archived) => {
    const item = plotPoints.find((p) => p.id === id);
    const isLocation = archived && item?.id === gameState.currentLocationId;
    const isPresent = archived && gameState.presentCharacterIds.includes(id);
    if (!isLocation && !isPresent) return setPlotPointArchived(id, archived);
    const what = isLocation ? "the current location" : "in the scene";
    if (!window.confirm(`"${item.name}" is ${what}. Archiving it removes it from the scene. Archive it?`)) return Promise.resolve(false);
    return archiveAndClear(id, {
      ...gameState,
      currentLocationId: isLocation ? "" : gameState.currentLocationId,
      presentCharacterIds: gameState.presentCharacterIds.filter((x) => x !== id),
    });
  };

  // Takes the last turn out of the transcript by its id. A chapter that ended on it ends one turn earlier (its updatedAt does not change).
  // Returns { chapters, discarded } or null (and changes nothing) when that turn is the only turn of a chapter.
  // chapters: the chapters as they are afterwards. discarded: a promise that settles when the proposals and the undo offer are done; it resolves true when something was undone.
  // When the turn ends a summary chapter the owner is asked first; the chapter then ends one turn earlier (undoable in Changes) and its text is kept.
  // Async: the chapter write is awaited, and when it fails nothing is erased (a chapter must not keep an end on a turn that is gone).
  const removeLastTurn = async () => {
    const last = turnsRef.current[turnsRef.current.length - 1];
    if (!last) return { chapters: summary, discarded: Promise.resolve(false) };
    const moved = moveChaptersBack(turnsRef.current, summary, last.id);
    if (!moved) {
      toast.error("This turn is the only turn of a summary chapter, so it cannot be removed.");
      return null;
    }
    const shortened = moved.flatMap((c, i) => (c !== summary[i] ? [i + 1] : []));
    if (shortened.length > 0) {
      if (erasingRef.current) return null;
      if (!window.confirm(`This turn is the last turn of summary chapter ${shortened.join(", ")}. Removing it ends the chapter one turn earlier. The chapter text is kept, and you can undo this in Changes. Continue?`)) return null;
      // No turnId on the change: a retry offers to undo the changes that came from the removed reply, and this one must stay.
      erasingRef.current = true;
      let written = false;
      try { written = await moveEnds(moved); } finally { erasingRef.current = false; }
      if (!written) {
        toast.error("The chapter could not be shortened, so the turn was not erased. Try again.");
        return null;
      }
      // A Send or a Load during the write changed the story: the turn that was to be erased is no longer the last one.
      if (turnsRef.current[turnsRef.current.length - 1]?.id !== last.id) return null;
    }
    setTurns((prev) => removeTurn(prev, last.id));
    return { chapters: moved, discarded: discardTurnWork(last) };
  };

  // Retry or erase of a reply: its pending and out-of-date proposals go, and the owner is offered an undo of what was applied from it (newest first).
  const discardTurnWork = async (turn) => {
    if (turn.role !== "assistant") return false;
    world.resetFor(turn.id);
    await discardProposalsOfTurn(turn.id);
    let undone = false;
    for (let round = 0; round < 50; round++) {
      const entries = await api.get(ApiPaths.Api_Changes, { silent: true }).catch(() => null);
      const applied = appliedEntriesOfTurn(entries, turn.id);
      if (applied.length === 0) return undone;
      if (round === 0 && !window.confirm(`${applied.length} applied ${applied.length === 1 ? "change" : "changes"} came from the removed reply. Undo ${applied.length === 1 ? "it" : "them"}, newest first?`)) return undone;
      if (!(await undoChange(applied[0].id))) return undone;
      undone = true;
    }
    return undone;
  };

  const eraseLastMessage = () => { removeLastTurn(); };

  // Streamed text goes to the turn made for this reply, found by its id.
  const handleStream = (turnId, data) => setTurns((prev) => appendToTurn(prev, turnId, data));

  const startGeneration = (messages, replyId) => {
    const id = ++generationRef.current;
    generateChat(messages, latest.current.settings, (data) => {
      if (id === generationRef.current) handleStream(replyId, data);
    }).then((ok) => {
      // Autosave the transcript once a generation has finished or been stopped. Skip a failed one (its text is
      // only an error line) and a stale one (a Load or a newer generation took over).
      if (ok && id === generationRef.current) {
        saveHistory(turnsRef.current);
        // review: the update runs after every reply; manual shows the Update world button; off does nothing.
        if (worldModeRef.current === "review") world.start(replyId);
      }
    });
  };

  // world: the plot points, game state and quests to use when the screen's copies are older than the files (after an undo).
  const contextFor = (history, chapters = latest.current.summary, world = {}) => {
    const now = latest.current;
    return buildContext({ settings: now.settings ?? {}, summary: chapters, turns: history, plotPoints: now.plotPoints, gameState: now.gameState, quests: now.quests, ...world });
  };

  // The reply turn gets its id before the reply starts. Every send, retry and continue makes a new one.
  // When the never-cut parts of the prompt exceed the budget, nothing is sent or changed: the owner sees why. Returns true when it started.
  const startReply = (history, chapters = latest.current.summary, worldNow = {}) => {
    const context = contextFor(history, chapters, worldNow);
    if (context.refused) {
      toast.error(context.refused);
      return false;
    }
    // A new story message stops a running world update; its chip then says "skipped, Update world".
    world.skip();
    // It stops a running summary draft too: extra calls must not block play. The auto trigger starts it again after the reply.
    summaryDraft.cancel();
    const reply = makeTurn("assistant");
    setTurns([...history, reply]);
    startGeneration(context.messages, reply.id);
    return true;
  };

  const handleSend = () => {
    if (!prompt) return;
    const history = [...turnsRef.current, makeTurn("user", prompt)];
    if (startReply(history)) setPrompt("");
  }

  // Retry replaces the last reply with a new turn (new id). When the last turn is the player's own, it only asks for a reply.
  // The prompt is checked before the reply is removed, so a refused retry changes nothing.
  // The owner's answer to the undo offer comes first: the new reply is built from the world as it is after that answer.
  const handleRetry = async () => {
    if (retryingRef.current) return;
    const current = turnsRef.current;
    if (current.length === 0) return;
    const last = current[current.length - 1];
    if (last.role !== "assistant") return void startReply(current);
    const chapters = moveChaptersBack(current, summary, last.id);
    if (!chapters) {
      toast.error("This turn is the only turn of a summary chapter, so it cannot be removed.");
      return;
    }
    const history = current.slice(0, -1);
    const context = contextFor(history, chapters);
    if (context.refused) {
      toast.error(context.refused);
      return;
    }
    retryingRef.current = true;
    setRetrying(true);
    try {
      const removed = await removeLastTurn();
      if (!removed) return;
      await finishRetry(removed, history, chapters);
    } finally {
      retryingRef.current = false;
      setRetrying(false);
    }
  };

  const finishRetry = async (removed, history, chapters) => {
    const gen = generationRef.current;
    const undone = await removed.discarded;
    // During the wait the owner may have sent, retried again, erased or loaded a game: then this retry is out of date and does nothing.
    // A send, retry and load bump generationRef; an erase changes the last turn.
    if (gen !== generationRef.current || turnsRef.current[turnsRef.current.length - 1]?.id !== history[history.length - 1]?.id) return;
    // Settings, plot points, quests and chapters may have changed during the wait (an Accept, a save): use the newest copies.
    // A chapter saved during the wait is in the newest chapters; if nothing changed they equal the moved ones.
    chapters = latest.current.summary ?? chapters;
    let worldNow = {};
    if (undone) {
      // The undo changed the world; the screen's copies are one render behind, so read the files again.
      const [gs, pp, qs] = await Promise.all([refetchGameState(), refetchPlotPoints(), refetchQuests()]);
      worldNow = { gameState: gs ?? latest.current.gameState, plotPoints: pp ?? latest.current.plotPoints, quests: qs ?? latest.current.quests };
    }
    startReply(history, chapters, worldNow);
  };

  const handleContinue = () => {
    if (retryingRef.current) return;
    if (turnsRef.current.length === 0) return;
    startReply(turnsRef.current);
  };

  // ---- the summary (V2-S9) ----
  const pendingSum = pendingSummary(proposals, turns, summary);
  // A draft or merge during a streaming reply or a retry would give Ollama two calls at once (and may swap its model under the reply).
  const summaryBlocked = () => {
    if (!loading && !retryingRef.current) return false;
    toast.error("Wait for the reply to finish, then summarize.");
    return true;
  };
  const handleSummarizeNow = () => {
    if (summaryBlocked()) return;
    const plan = planDraft(turns, summary, settings ?? {}, { auto: false });
    if (!plan) {
      toast.error("There is nothing to summarize yet: the last turns always stay as they are.");
      return;
    }
    summaryDraft.start("draft", plan, { manual: true });
  };
  const handleMergeChapters = () => {
    if (summaryBlocked()) return;
    if (!pickMergeRun(summary)) {
      toast.error("There are not enough old chapters to merge.");
      return;
    }
    summaryDraft.start("merge", null, { manual: true });
  };
  const handleRetrySummary = () => (summaryDraft.run?.kind === "merge" ? handleMergeChapters() : handleSummarizeNow());
  const handleAcceptSummary = (text) => acceptProposal(pendingSum.members[0].id, text === undefined ? undefined : { text });
  const handleDeclineSummary = () => declineProposal(pendingSum.members[0].id);

  // After every change that can make a draft or merge due (a finished reply, an accepted or declined summary, a Load, a setting) look again.
  // A key stops the same attempt from repeating: a failed draft is tried again only after the story or the chapters changed.
  const autoSummaryKey = useRef("");
  const worldStatus = world.run?.status;
  const draftStatus = summaryDraft.run?.status;
  const startSummary = summaryDraft.start;
  useEffect(() => {
    if (loading || loadBusy || retryingRef.current || !settings || proposalsStatus !== "ready") return;
    if (worldStatus === "running" || draftStatus === "running") return;
    // A draft cancelled by a world update must be asked for again, even when the key is the same as before.
    if (draftStatus === "cancelled") autoSummaryKey.current = "";
    const next = nextAutoSummary({ turns, chapters: summary, settings, proposals });
    if (!next) return;
    const key = `${next.kind}:${next.plan?.toTurnId ?? ""}:${turns.length}:${summary.map((c) => `${c.id}.${c.rev}`).join(",")}:${worldStatus}`;
    if (autoSummaryKey.current === key) return;
    autoSummaryKey.current = key;
    startSummary(next.kind, next.plan);
  }, [turns, summary, settings, proposals, proposalsStatus, loading, loadBusy, worldStatus, draftStatus, startSummary]);

  const worldProposals = worldProposalsOnly(proposals);
  const proposalCtx = { plotPoints, quests, proposals: worldProposals };
  const lastTurn = turns[turns.length - 1];
  // Under a reply: its proposals, and (under the last reply, when nothing is being written) the world update chip.
  const renderTurnExtras = (turn) => {
    const own = worldProposals.filter((p) => p.turnId === turn.id);
    const showChip = turn.role === "assistant" && turn === lastTurn && !loading && turn.text.trim() !== "";
    if (own.length === 0 && !showChip) return null;
    return (
      <div className="turn-extras" data-turn-extras={turn.id}>
        <ProposalCards proposals={own} ctx={proposalCtx} busy={proposalsBusy} onAccept={acceptProposal} onDecline={declineProposal} />
        {showChip && <WorldUpdateChip mode={worldMode} run={world.run} turnId={turn.id} onRun={() => world.start(turn.id)} onStop={world.skip} />}
      </div>
    );
  };

  return (
    <>
      <StoryLayout
        banner={<OllamaBanner {...ollamaStatus} onRetry={ollamaStatus.recheck} />}
        topBar={
          <TopAppBar
            saveHistory={() => saveHistory(turns)}
            openSmallModal={openSmallModal}
            openLargeModal={openLargeModal}
          />
        }
        scene={<SceneHeader {...sceneProps({ gameState, plotPoints, quests, status: gameStateStatus })} />}
        story={
          <Canvas
            turns={turns}
            onEditTurn={(id, newValue) => setTurns((prev) => editTurn(prev, id, newValue))}
            renderAfter={renderTurnExtras}
          />
        }
        side={
          <WorldPanel
            gameState={gameState}
            status={gameStateStatus}
            refreshFailed={gameStateRefreshFailed}
            onRetry={refetchGameState}
            plotPoints={plotPoints}
            quests={quests}
            onEdit={() => openLargeModal(LargeModalTypeEnum.GAME_STATE)}
          />
        }
        strip={
          <>
            <PendingChip
              count={pendingCount(worldProposals)}
              onClick={() => openLargeModal(LargeModalTypeEnum.REVIEW)}
              quick={{ proposals: worldProposals, ctx: proposalCtx, busy: proposalsBusy, onAccept: acceptProposal, onDecline: declineProposal }}
            />
            {!phone && <LocationChip gameState={gameState} plotPoints={plotPoints} onClick={() => openLargeModal(LargeModalTypeEnum.GAME_STATE)} />}
            <SummaryBanner pending={pendingSum} run={summaryDraft.run} onOpen={() => openLargeModal(LargeModalTypeEnum.SUMMARIZE)} onRetry={handleRetrySummary} />
          </>
        }
        input={
          loading ?
          <LoadingIndicator onStop={stopGeneration} />
          :
          <UserInput
            value={prompt}
            onChange={setPrompt}
            placeholder="Describe your action or dialogue"
            onSend={handleSend}
            eraseLastMessage={eraseLastMessage}
            retry={handleRetry}
            continueChat={handleContinue}
            replyLength={settings?.replyLength}
            onReplyLength={settings ? (replyLength) => saveSettings({ ...settings, replyLength }) : undefined}
            numPredict={settings?.options?.num_predict}
          />
        }
      />
      {isSmallModalOpen && <SavedGamesModal smallModalTypeEnum={smallModalTypeEnum} listGames={listGames} renameGame={renameGame} deleteGame={deleteGame} onConfirm={handleSaveSmallModal} onCancel={handleCancelSmallModal} />}
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.PLOT_POINTS &&
        <PlotPointsModal
          closeModal={closeLargeModal}
          plotPoints={plotPoints}
          savePlotPoint={savePlotPoint}
          setPlotPointArchived={archivePlotPoint}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.QUESTS &&
        <QuestsModal
          closeModal={closeLargeModal}
          quests={quests}
          saveQuest={saveQuest}
          deleteQuest={deleteQuest}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.GAME_STATE &&
        <GameStateModal
          closeModal={closeLargeModal}
          gameState={gameState}
          plotPoints={plotPoints}
          saveGameState={saveGameState}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.CHANGES &&
        <ChangesModal
          closeModal={closeLargeModal}
          entries={changeEntries}
          status={changesStatus}
          refetch={refetchChanges}
          undo={undoChange}
          turnIds={new Set(turns.map((t) => t.id))}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.REVIEW &&
        <ReviewModal
          closeModal={closeLargeModal}
          proposals={worldProposals}
          status={proposalsStatus}
          refetch={refetchProposals}
          busy={proposalsBusy}
          turns={turns}
          ctx={proposalCtx}
          onAccept={acceptProposal}
          onDecline={declineProposal}
          onAcceptAll={acceptAllProposals}
        />
      }
      {
        isLargeModalOpen && largeModalTypeEnum === LargeModalTypeEnum.PROMPT_PREVIEW &&
        <PromptPreviewModal
          closeModal={closeLargeModal}
          streaming={loading && turns[turns.length - 1]?.role === "assistant"}
          pendingSummary={pendingSum}
          context={contextFor(prompt ? [...turns, { id: "t_preview", role: "user", text: prompt }] : turns)}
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
          chapters={summary}
          turns={turns}
          pending={pendingSum}
          run={summaryDraft.run}
          busy={proposalsBusy}
          replying={loading || retrying}
          onSummarizeNow={handleSummarizeNow}
          onMerge={handleMergeChapters}
          onAccept={handleAcceptSummary}
          onDecline={handleDeclineSummary}
          onEditChapter={editChapter}
          onStop={summaryDraft.cancel}
          closeModal={closeLargeModal}
        />
      }
    </>
  );
}