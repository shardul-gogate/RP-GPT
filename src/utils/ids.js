// A new unique id for a plot point, quest or generation. crypto.randomUUID needs a secure context (localhost counts);
// the fallback covers other hosts and test environments.
export const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;


// Plot point ids are "pp_" plus 8 letters or digits (V2_PLAN §3.1); the backend checks the format.
export const newPlotPointId = () => {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(8)) : Array.from({ length: 8 }, () => Math.floor(Math.random() * 256));
  return "pp_" + Array.from(bytes, (b) => chars[b % chars.length]).join("");
};
