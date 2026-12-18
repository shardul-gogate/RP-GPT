import { faGear, faScroll, faBook, faFloppyDisk, faDownload, faUpload, faWandSparkles, faLocationDot, faEye, faClockRotateLeft, faInbox } from "@fortawesome/free-solid-svg-icons";
import { TopBar } from "./ui/TopBar";
import { LargeModalTypeEnum, SmallModalTypEnum } from "../utils/enums";

// The top bar of the page (V2_UI §2, §12.3): the title and the tools in three groups. Opens the windows; owns no state.
export default function TopAppBar({ saveHistory, openSmallModal, openLargeModal }) {
  const large = (type) => () => openLargeModal(type);
  const groups = [
    { label: "Story", items: [
      { id: "prompt", icon: faEye, label: "Prompt preview", onClick: large(LargeModalTypeEnum.PROMPT_PREVIEW) },
      { id: "changes", icon: faClockRotateLeft, label: "Changes", onClick: large(LargeModalTypeEnum.CHANGES) },
      { id: "review", icon: faInbox, label: "Review", onClick: large(LargeModalTypeEnum.REVIEW) },
    ] },
    { label: "World", items: [
      { id: "plot", icon: faBook, label: "Plot Points", onClick: large(LargeModalTypeEnum.PLOT_POINTS) },
      { id: "quests", icon: faScroll, label: "Quests", onClick: large(LargeModalTypeEnum.QUESTS) },
      { id: "state", icon: faLocationDot, label: "Game state", onClick: large(LargeModalTypeEnum.GAME_STATE) },
    ] },
    { label: "Game", items: [
      { id: "quick", icon: faFloppyDisk, label: "Quick Save", onClick: saveHistory },
      { id: "save", icon: faDownload, label: "Full Save", onClick: () => openSmallModal(SmallModalTypEnum.SAVE) },
      { id: "load", icon: faUpload, label: "Load", onClick: () => openSmallModal(SmallModalTypEnum.LOAD) },
      { id: "summary", icon: faWandSparkles, label: "Summarize", onClick: large(LargeModalTypeEnum.SUMMARIZE) },
      { id: "settings", icon: faGear, label: "Settings", onClick: large(LargeModalTypeEnum.SETTINGS) },
    ] },
  ];
  return <TopBar title="RP-GPT" groups={groups} />;
}
