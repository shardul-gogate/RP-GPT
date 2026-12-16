import { useEffect } from "react";

// For a modal that is open while its component is mounted: moves focus into it, keeps Tab inside it,
// and gives focus back to the control that opened it on close. Escape is handled by the modal itself.
export function useModalFocus(ref) {
  useEffect(() => {
    const opener = document.activeElement;
    const node = ref.current;
    const focusables = () => [...node.querySelectorAll('button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled);
    (focusables()[0] ?? node).focus();
    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return e.preventDefault();
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    node.addEventListener("keydown", onKeyDown);
    return () => {
      node.removeEventListener("keydown", onKeyDown);
      if (opener && typeof opener.focus === "function") opener.focus();
    };
  }, [ref]);
}
