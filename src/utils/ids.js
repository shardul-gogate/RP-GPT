// A new unique id for a plot point, quest or generation. crypto.randomUUID needs a secure context (localhost counts);
// the fallback covers other hosts and test environments.
export const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
