// Story turns and summary chapters (V2_PLAN §2). A turn is { id, role, text, createdAt, updatedAt }.
// A chapter is { id, fromTurnId, toTurnId, text, updatedAt }; its range is by turn id, never by array position.
import { newTurnId, newChapterId } from "./ids";

export const nowIso = () => new Date().toISOString();

export const makeTurn = (role, text = "", now = nowIso()) => ({ id: newTurnId(), role, text, createdAt: now, updatedAt: now });

// Streamed text is not an edit: updatedAt stays equal to createdAt until the owner edits the text.
export const appendToTurn = (turns, id, extra) => turns.map((t) => (t.id === id ? { ...t, text: t.text + extra } : t));

// An edit sets updatedAt to now, and always to a time strictly after the old one so the "edited after summary" mark cannot be missed
// when two edits fall in the same millisecond. (shortcut: newer than the turn's old updatedAt, not than a chapter's; an edit in the
// same millisecond as a chapter's updatedAt would not show the mark. Not reachable by hand.) An unchanged text is not an edit.
export const editTurn = (turns, id, text, now = nowIso()) => turns.map((t) => {
  if (t.id !== id || t.text === text) return t;
  const after = Math.max(Date.parse(now), Date.parse(t.updatedAt) + 1);
  return { ...t, text, updatedAt: new Date(after).toISOString() };
});

export const removeTurn = (turns, id) => turns.filter((t) => t.id !== id);

// Position of a chapter's last turn, or -1 when that turn is gone.
export const chapterEndIndex = (turns, chapter) => turns.findIndex((t) => t.id === chapter.toTurnId);
const chapterStartIndex = (turns, chapter) => turns.findIndex((t) => t.id === chapter.fromTurnId);

// Index of the last turn covered by any chapter (-1 when none is). A chapter whose last turn is not in the transcript
// (Load Game of mismatched files is allowed) is skipped: the last chapter that still resolves decides.
export const lastCoveredIndex = (turns, chapters) => {
  for (let i = chapters.length - 1; i >= 0; i--) {
    const at = chapterEndIndex(turns, chapters[i]);
    if (at !== -1) return at;
  }
  return -1;
};

// The turns a chapter covers, in order.
export const chapterTurns = (turns, chapter) => {
  const from = chapterStartIndex(turns, chapter);
  const to = chapterEndIndex(turns, chapter);
  return from === -1 || to === -1 || to < from ? [] : turns.slice(from, to + 1);
};

// Derived, never stored: a chapter is "edited after summary" when a turn it covers has an updatedAt strictly newer than the chapter's.
export const chapterEditedAfterSummary = (turns, chapter) =>
  chapterTurns(turns, chapter).some((t) => Date.parse(t.updatedAt) > Date.parse(chapter.updatedAt));

// When the last turn is removed, a chapter that ends on it ends one turn earlier. updatedAt is not touched.
// Returns the new chapters, or null when the turn is the only turn of a chapter (the chapter would cover nothing; the caller refuses).
export const moveChaptersBack = (turns, chapters, removedId) => {
  const at = turns.findIndex((t) => t.id === removedId);
  const result = [];
  for (const c of chapters) {
    if (c.toTurnId !== removedId) { result.push(c); continue; }
    if (at - 1 < chapterStartIndex(turns, c)) return null;
    result.push({ ...c, toTurnId: turns[at - 1].id });
  }
  return result;
};

// A new chapter covers the turns after the last chapter up to the last turn. Null when there are none.
export const nextChapter = (turns, chapters, text, now = nowIso()) => {
  const start = lastCoveredIndex(turns, chapters) + 1;
  if (turns.length === 0 || start > turns.length - 1) return null;
  return { id: newChapterId(), fromTurnId: turns[start].id, toTurnId: turns[turns.length - 1].id, text, updatedAt: now };
};
