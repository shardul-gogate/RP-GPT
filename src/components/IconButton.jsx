import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGear, faScroll, faBook, faFloppyDisk, faDownload, faUpload, faXmark, faWandSparkles, faLocationDot, faEye, faClockRotateLeft, faInbox } from '@fortawesome/free-solid-svg-icons';
import { IconButtonEnum } from '../utils/enums';

export function IconButton({ icon, onClick }) {
    const getIcon = () => {
        switch (icon) {
            case IconButtonEnum.SETTINGS:
                return faGear;
            case IconButtonEnum.QUESTS:
                return faScroll;
            case IconButtonEnum.GAME_STATE:
                return faLocationDot;
            case IconButtonEnum.PLOT_POINTS:
                return faBook;
            case IconButtonEnum.QUICK_SAVE:
                return faFloppyDisk;
            case IconButtonEnum.FULL_SAVE:
                return faDownload;
            case IconButtonEnum.LOAD:
                return faUpload;
            case IconButtonEnum.CLOSE:
                return faXmark;
            case IconButtonEnum.SUMMARIZE:
                return faWandSparkles;
            case IconButtonEnum.PROMPT_PREVIEW:
                return faEye;
            case IconButtonEnum.CHANGES:
                return faClockRotateLeft;
            case IconButtonEnum.REVIEW:
                return faInbox;
            default:
                return null;
        }
    };

    const getTooltip = () => {
        switch (icon) {
            case IconButtonEnum.SETTINGS:
                return "Settings";
            case IconButtonEnum.QUESTS:
                return "Quests";
            case IconButtonEnum.GAME_STATE:
                return "Game state";
            case IconButtonEnum.PLOT_POINTS:
                return "Plot Points";
            case IconButtonEnum.QUICK_SAVE:
                return "Quick Save";
            case IconButtonEnum.FULL_SAVE:
                return "Full Save";
            case IconButtonEnum.LOAD:
                return "Load";
            case IconButtonEnum.CLOSE:
                return "Close";
            case IconButtonEnum.SUMMARIZE:
                return "Summarize";
            case IconButtonEnum.PROMPT_PREVIEW:
                return "Prompt preview";
            case IconButtonEnum.CHANGES:
                return "Changes";
            case IconButtonEnum.REVIEW:
                return "Review";
            default:
                return null;
        }
    };


    return (
        <button
            type='button'
            className='top-app-bar-icon-button'
            onClick={onClick}
            title={getTooltip()}
            aria-label={getTooltip()}
        >
            <FontAwesomeIcon icon={getIcon()} size='2x' />
        </button>
    );
}
