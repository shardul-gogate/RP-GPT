import { Toaster, ToastBar } from "react-hot-toast";
import { cx } from "./cx";

// A short result message (V2_UI §12.3). kind: info | success | error. Errors are role="alert", the rest role="status".
export function Toast({ kind = "info", children }) {
  return <div className={cx("ui-toast", `ui-toast--${kind}`)} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

// The host of every toast the app raises with react-hot-toast. It only styles them (classes from ui.css); callers keep using toast.error(...).
// A toast is never the only place an error shows: the screens also show the failure in their own state.
export function ToastHost() {
  return (
    <Toaster
      position="bottom-center"
      toastOptions={{
        className: "ui-toast ui-toast--info",
        style: { background: "none", boxShadow: "none", padding: 0, maxWidth: "min(90vw, 560px)", color: "inherit" },
        success: { className: "ui-toast ui-toast--success" },
        error: { className: "ui-toast ui-toast--error" },
      }}
    >
      {/* react-hot-toast gives every toast role="status" (a per-toast default beats toastOptions), so an error is made an alert here */}
      {(t) => <ToastBar toast={t.type === "error" ? { ...t, ariaProps: { role: "alert", "aria-live": "assertive" } } : t} />}
    </Toaster>
  );
}
