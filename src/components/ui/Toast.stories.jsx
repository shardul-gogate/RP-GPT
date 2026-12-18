import { Toast } from "./Toast";

export default { title: "UI/Toast", parameters: { layout: "padded" } };
export const Info = { render: () => <Toast kind="info">Saved to the quick-save slot.</Toast> };
export const Success = { render: () => <Toast kind="success">Game saved.</Toast> };
export const ErrorToast = { render: () => <Toast kind="error">Could not reach the server.</Toast> };
