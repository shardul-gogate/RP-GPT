import { useState } from "react";
import { PlotPointLimits as L } from "../utils/constants";

// A list of short items: an input plus chips with a remove button, and a counter (V2_UI §8). At the limit the input is off and a line says so.
export default function ListField({ label, items, onChange, max = L.listMax, itemMax = L.listItemMax }) {
  const [text, setText] = useState("");
  const add = () => {
    const value = text.trim();
    if (!value || items.length >= max || items.includes(value)) return;
    onChange([...items, value]);
    setText("");
  };
  const full = items.length >= max;
  return (
    <fieldset className="plot-point-list-field">
      <legend>{label} ({items.length}/{max})</legend>
      <div className="plot-point-triggers">
        {items.map((item) => (
          <span className="plot-point-trigger" key={item}>
            {item}
            <button type="button" aria-label={`Remove ${label}: ${item}`} onClick={() => onChange(items.filter((i) => i !== item))}>x</button>
          </span>
        ))}
      </div>
      <div className="list-field-add">
        <input
          type="text"
          aria-label={`New ${label}`}
          value={text}
          maxLength={itemMax}
          disabled={full}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <button type="button" disabled={full || !text.trim()} onClick={add} aria-label={`Add ${label}`}>Add</button>
      </div>
      {full && <span className="field-note">Limit of {max} reached.</span>}
    </fieldset>
  );
}
