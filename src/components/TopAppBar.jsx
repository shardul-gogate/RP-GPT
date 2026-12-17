import { IconButton } from "./IconButton";
import { IconButtonEnum, LargeModalTypeEnum, SmallModalTypEnum } from "../utils/enums";

export default function TopAppBar({ saveHistory, openSmallModal, openLargeModal }) {

  return (
    <div className='top-app-bar'>
      <div className="top-app-bar-title">RP-GPT</div>
      <div className='top-app-bar-button-row' role="toolbar" aria-label="Tools">
        <IconButton icon={IconButtonEnum.QUICK_SAVE} onClick={saveHistory} />
        <IconButton icon={IconButtonEnum.FULL_SAVE} onClick={() => openSmallModal(SmallModalTypEnum.SAVE)} />
        <IconButton icon={IconButtonEnum.LOAD} onClick={() => openSmallModal(SmallModalTypEnum.LOAD)} />
        <IconButton icon={IconButtonEnum.PLOT_POINTS} onClick={() => openLargeModal(LargeModalTypeEnum.PLOT_POINTS)} />
        <IconButton icon={IconButtonEnum.GAME_STATE} onClick={() => openLargeModal(LargeModalTypeEnum.GAME_STATE)} />
        <IconButton icon={IconButtonEnum.QUESTS} onClick={() => openLargeModal(LargeModalTypeEnum.QUESTS)} />
        <IconButton icon={IconButtonEnum.REVIEW} onClick={() => openLargeModal(LargeModalTypeEnum.REVIEW)} />
        <IconButton icon={IconButtonEnum.CHANGES} onClick={() => openLargeModal(LargeModalTypeEnum.CHANGES)} />
        <IconButton icon={IconButtonEnum.PROMPT_PREVIEW} onClick={() => openLargeModal(LargeModalTypeEnum.PROMPT_PREVIEW)} />
        <IconButton icon={IconButtonEnum.SUMMARIZE} onClick={() => openLargeModal(LargeModalTypeEnum.SUMMARIZE)} />
        <IconButton icon={IconButtonEnum.SETTINGS} onClick={() => openLargeModal(LargeModalTypeEnum.SETTINGS)} />
      </div>
    </div>
  );
}
