import { useLayoutEffect, useRef } from "react";
import SettingsModal from "./SettingsModal";
import { settings, models, noop } from "../stories/fixtures";

export default { title: "Screens/Settings" };

// Types a bad value into the field named by `label`, as a person would, so the form shows its own error.
function WithTyped({ label, value, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const input = [...ref.current.querySelectorAll("label")].find((l) => l.textContent.startsWith(label))?.querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, [label, value]);
  return <div ref={ref}>{children}</div>;
}

const form = (s = settings) => <SettingsModal settings={s} saveSettings={noop} ollamaModels={models} closeModal={noop} />;
export const Valid = { render: () => form() };
export const Invalid = { render: () => <WithTyped label="Recent turns kept" value="0">{form()}</WithTyped> };
export const WorldModelWarning = { render: () => form({ ...settings, worldModel: "qwen2.5:7b" }) };
export const NoModelsLoaded = { render: () => <SettingsModal settings={settings} saveSettings={noop} ollamaModels={[]} closeModal={noop} /> };
