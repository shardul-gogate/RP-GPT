import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';
import { postChanges } from '../utils/changes';

// The summary chapters (summary.json). They are read here and written only through /api/changes (V2_PLAN §5), so every edit is in the change log and can be undone.
// onChanged: runs after a write, so the change log refetches.
export function useSummary({ onChanged } = {}) {
  const [summary, setSummaryState] = useState([]);
  const summaryRef = useRef([]);
  const setSummary = (list) => { summaryRef.current = list; setSummaryState(list); };

  const refetch = useCallback(() => api.get(ApiPaths.Api_Summary)
    .then((data) => { setSummary(data); return data; })
    .catch(() => undefined), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Sends the changes, then reads the chapters again (the server owns rev and updatedAt). Resolves true on success; api has toasted a failure.
  const write = async (changes) => {
    try {
      await postChanges(changes, { source: 'user' });
      return true;
    } catch {
      return false;
    } finally {
      await refetch();
      onChanged?.();
    }
  };

  // The owner edits a chapter's text: the chapter is marked edited and its updatedAt moves (so it can show "edited after summary" for later turn edits).
  const editChapter = (chapter, text) => write([{ file: 'summary', op: 'update', target: chapter.id, baseRev: chapter.rev, value: { ...chapter, text, edited: true } }]);

  // Erasing or retrying the last turn ends the chapters that ended on it one turn earlier. The new list is shown at once (Retry builds its prompt from it);
  // the write keeps each chapter's updatedAt and can be undone.
  const moveEnds = (moved) => {
    const before = summaryRef.current;
    const changes = moved.flatMap((c, i) => (c !== before[i] ? [{ file: 'summary', op: 'update', target: c.id, baseRev: before[i].rev, value: c }] : []));
    setSummary(moved);
    return write(changes);
  };

  return { summary, refetch, editChapter, moveEnds };
}
