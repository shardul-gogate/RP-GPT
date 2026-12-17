// A new unique id for a plot point, quest or generation. crypto.randomUUID needs a secure context (localhost counts);
// the fallback covers other hosts and test environments.
export const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;


// Plot point, quest and objective ids are a prefix plus 8 letters or digits (V2_PLAN §3.1, §3.3); the backend checks the format.
const prefixedId = (prefix) => {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(8)) : Array.from({ length: 8 }, () => Math.floor(Math.random() * 256));
  return prefix + Array.from(bytes, (b) => chars[b % chars.length]).join("");
};
export const newPlotPointId = () => prefixedId("pp_");
export const newQuestId = () => prefixedId("q_");
export const newObjectiveId = () => prefixedId("o_");
// Turn and chapter ids (V2_PLAN §2); the backend checks the format. Turn ids are made here, before a reply starts.
export const newTurnId = () => prefixedId("t_");
export const newChapterId = () => prefixedId("c_");
// A group id ties the changes of one request together (all or nothing). The backend checks the format.
export const newGroupId = () => prefixedId("g_");
