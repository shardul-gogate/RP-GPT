// Helpers for the review screen (V2_PLAN §5). Pure: no fetch, no React.
// A proposal is { id, turnId, createdAt, groupId, change, baseRev, status: pending|declined|stale, kinds, delta?, decidedAt? }.

// Linked proposals (same groupId) act as one. A group with one out-of-date member is out of date as a whole.
// Returns [{ key, members, status }] in the order the first member appears.
export const groupProposals = (proposals) => {
  const groups = [];
  const byGroup = new Map();
  for (const p of proposals) {
    if (p.groupId === "") { groups.push({ key: p.id, members: [p] }); continue; }
    if (!byGroup.has(p.groupId)) {
      const group = { key: p.groupId, members: [] };
      byGroup.set(p.groupId, group);
      groups.push(group);
    }
    byGroup.get(p.groupId).members.push(p);
  }
  return groups.map((g) => ({
    ...g,
    status: g.members.some((m) => m.status === "stale") ? "stale" : g.members.every((m) => m.status === "declined") ? "declined" : "pending",
  }));
};

// Groups of the pending (not stale, not declined) proposals: what Accept all applies.
export const acceptableGroups = (proposals) => groupProposals(proposals).filter((g) => g.status === "pending");

// "N pending changes": the proposals of groups that can still be accepted. Out-of-date and declined ones are not counted,
// and neither is a pending member of a group that has an out-of-date member.
export const pendingCount = (proposals) => acceptableGroups(proposals).reduce((n, g) => n + g.members.length, 0);

// The newest applied entries of a turn's changes, newest first (the log lists the newest last).
export const appliedEntriesOfTurn = (entries, turnId) =>
  (Array.isArray(entries) ? entries : []).filter((e) => e.turnId === turnId && e.status === "applied").reverse();

const empty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const show = (v) => (empty(v) ? "(empty)" : Array.isArray(v) ? v.map(showOne).join(", ") : showOne(v));
const showOne = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : String(v));
const Hidden = ["id", "rev", "createdAt", "updatedAt", "source", "archived", "locked", "sample", "type", "turnId"];
const FieldLabels = { timeOfDay: "Time", day: "Day", year: "Year" };

const itemName = (item) => (item ? item.name || (item.plot ? item.plot.slice(0, 40) : "") : "");

// The name of a plot point or quest by id: the stored item, or the item a proposal of this list creates.
const makeNamer = (items, proposals, file) => (id) => {
  const stored = items.find((x) => x.id === id);
  if (stored) return itemName(stored) || id;
  const created = proposals.find((p) => p.change.file === file && p.change.op === "create" && p.change.target === id);
  return itemName(created?.change.value) || "(unknown)";
};

const fieldRows = (before, after) =>
  Object.keys(after).filter((k) => !Hidden.includes(k) && JSON.stringify(before?.[k]) !== JSON.stringify(after[k]))
    .map((k) => ({ label: k, before: before ? show(before[k]) : "", after: show(after[k]) }));

// What one proposal changes: { title, kinds, rows: [{ label, before, after }] }. before is "" for a create.
// ctx: { plotPoints, quests, proposals } as the screen has them now.
export const describeProposal = (p, { plotPoints = [], quests = [], proposals = [] } = {}) => {
  const place = makeNamer(plotPoints, proposals, "plotpoints");
  const quest = makeNamer(quests, proposals, "quests");
  const d = p.delta;
  const base = { kinds: p.kinds };
  if (d?.kind === "time") {
    return { ...base, title: "Time", rows: Object.keys(d.to).map((k) => ({ label: FieldLabels[k] ?? k, before: show(d.from[k]), after: show(d.to[k]) })) };
  }
  if (d?.kind === "location") return { ...base, title: "Location", rows: [{ label: "Location", before: d.from ? place(d.from) : "(none)", after: d.to ? place(d.to) : "(none)" }] };
  if (d?.kind === "enter") return { ...base, title: `${place(d.id)} enters the scene`, rows: [] };
  if (d?.kind === "leave") return { ...base, title: `${place(d.id)} leaves the scene`, rows: [] };
  if (d?.kind === "quest_state") return { ...base, title: `Quest: ${quest(p.change.target)}`, rows: [{ label: "State", before: d.from, after: d.to }] };
  if (d?.kind === "add_objective") return { ...base, title: `Quest: ${quest(p.change.target)}`, rows: [{ label: "New objective", before: "", after: d.text }] };
  if (d?.kind === "objective_state") {
    const q = quests.find((x) => x.id === p.change.target);
    const text = q?.objectives?.find((o) => o.id === d.objectiveId)?.text ?? "(objective)";
    return { ...base, title: `Quest: ${quest(p.change.target)}`, rows: [{ label: `Objective "${text}"`, before: d.from, after: d.to }] };
  }
  const { file, op, target, value } = p.change;
  if (op === "create") {
    const kind = file === "quests" ? "quest" : value.type ?? "item";
    const rows = fieldRows(null, file === "quests" ? { ...value, objectives: (value.objectives ?? []).map((o) => o.text) } : value);
    return { ...base, title: `New ${kind}: ${itemName(value) || target}`, rows };
  }
  const current = (file === "quests" ? quests : plotPoints).find((x) => x.id === target);
  return { ...base, title: `Change ${itemName(current) || itemName(value) || target}`, rows: fieldRows(current, value ?? {}) };
};

// Text for the turn a proposal came from, for the inbox.
export const turnPreview = (turns, turnId) => {
  const t = turns.find((x) => x.id === turnId);
  return t ? t.text.slice(0, 60) : "turn removed";
};
