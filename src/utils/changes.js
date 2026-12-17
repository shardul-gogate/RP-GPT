import { ApiPaths } from "./constants";
import api from "./api";

// Sends changes to POST /api/changes (V2_PLAN §5). Resolves the response data { entries, files } or rejects with the server message (api shows the toast).
// Every change is { file, op, target?, baseRev?, value? }; changes that must succeed or fail together share a groupId.
export const postChanges = (changes, { groupId, turnId, source } = {}) =>
  api.post(ApiPaths.Api_Changes, { ...(groupId ? { groupId } : {}), ...(turnId ? { turnId } : {}), ...(source ? { source } : {}), changes });

// Applies the entries the server answered with to a list, so a late answer does not overwrite a newer one: each item is replaced by id.
// Used by the hooks with the list in their ref, never with a render closure.
export const applyEntries = (list, entries, file) =>
  entries.filter((e) => e.file === file).reduce((acc, e) => {
    if (e.after === null) return acc.filter((x) => x.id !== e.target);
    const i = acc.findIndex((x) => x.id === e.target);
    return i < 0 ? [...acc, e.after] : acc.map((x, j) => (j === i ? e.after : x));
  }, list);

// The game state the entries produced, or the current one when none of them is newer.
export const applyGameStateEntries = (current, entries) =>
  entries.filter((e) => e.file === "gamestate").reduce((acc, e) => (e.after.revision > acc.revision ? e.after : acc), current);

const Quiet = ["rev", "updatedAt", "revision"];
const changedFields = (before, after) =>
  Object.keys({ ...before, ...after }).filter((k) => !Quiet.includes(k) && JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]));

export const entryTitle = (e) => {
  const v = e.after ?? e.before ?? {};
  if (e.file === "summary") return `chapter "${(v.text ?? "").slice(0, 40)}"`;
  return v.name || (v.plot ? v.plot.slice(0, 40) : "") || (e.file === "gamestate" ? "Game state" : e.target);
};

// One line for the log: "update Mira: name, aliases".
export const entrySummary = (e) => {
  if (e.op === "update" || e.op === "set") {
    const fields = changedFields(e.before, e.after);
    return `${e.op === "set" ? "set" : "update"} ${entryTitle(e)}: ${fields.length ? fields.join(", ") : "no field changed"}`;
  }
  return `${e.op} ${entryTitle(e)}`;
};

export const FileLabels = { plotpoints: "Plot points", gamestate: "Game state", quests: "Quests", summary: "Summary" };

// The log as rows, newest first. The entries of one group are one row (a group is written in one batch, so its entries are neighbours).
export const logRows = (entries) => {
  const rows = [];
  for (const e of entries) {
    const last = rows[rows.length - 1];
    if (e.groupId && last && last.groupId === e.groupId) last.entries.push(e);
    else rows.push({ groupId: e.groupId, entries: [e] });
  }
  return rows.reverse();
};

// True when a newer applied entry (outside this row) touches the same target as one of the row's entries, so Undo needs the newer ones undone too.
export const rowHasNewer = (entries, row) => {
  const inRow = new Set(row.entries.map((e) => e.id));
  return row.entries.some((e) => {
    const index = entries.findIndex((x) => x.id === e.id);
    return entries.some((x, j) => j > index && !inRow.has(x.id) && x.status === "applied" && x.file === e.file && x.target === e.target);
  });
};

// The applied entries an undo of this row takes with it besides the row's own: newer entries on the same items, and their groups,
// again and again (the same closure the server uses). Newest first not needed here; callers only name them.
export const newerEntries = (entries, row) => {
  const chosen = new Set(row.entries.map((e) => e.id))
  const base = new Set(chosen)
  let grew = true
  while (grew) {
    grew = false
    for (const id of [...chosen]) {
      const i = entries.findIndex((x) => x.id === id)
      const e = entries[i]
      for (let j = i + 1; j < entries.length; j++) {
        const x = entries[j]
        if (x.status !== "applied" || chosen.has(x.id) || x.file !== e.file || x.target !== e.target) continue
        for (const m of entries) if (m.status === "applied" && (m.id === x.id || (x.groupId !== "" && m.groupId === x.groupId)) && !chosen.has(m.id)) { chosen.add(m.id); grew = true }
      }
    }
  }
  return entries.filter((e) => chosen.has(e.id) && !base.has(e.id))
}
