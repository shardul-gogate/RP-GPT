// Joins class names, skipping empty ones.
export const cx = (...names) => names.filter(Boolean).join(" ");
