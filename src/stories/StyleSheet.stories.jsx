import { useEffect, useState } from "react";
import { Button } from "../components/ui/Button";
import { Chip, Badge } from "../components/ui/Chip";
import { Icon, MockupIcons } from "../components/ui/Icon";

// The components sheet of the Tavern mockup (docs/mockups/tavern/style-a-tavern-kit.png), drawn from the real tokens and components, so a drift shows in the screenshots.
export default { title: "Foundations/Style sheet", parameters: { layout: "fullscreen" } };

const ColourTokens = ["surface-0", "surface-1", "surface-2", "surface-3", "border", "text", "text-muted", "text-disabled", "text-on-accent", "accent", "accent-quiet", "focus", "state-pending", "state-accepted", "state-stale", "state-error", "state-warning", "state-error-bg", "state-warning-bg"];

const channel = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const Pairs = [["text", "surface-0"], ["text-muted", "surface-0"], ["focus", "surface-0", 3], ["text", "surface-1"], ["text-muted", "surface-1"], ["text", "surface-2"], ["text-muted", "surface-2"], ["text", "surface-3"], ["text-on-accent", "accent"], ["accent", "surface-1"], ["state-error", "state-error-bg"], ["state-warning", "state-warning-bg"]];

// The contrast table is computed from the tokens as they are in the page, not typed.
function ContrastTable() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const value = (name) => style.getPropertyValue(`--${name}`).trim();
    setRows(Pairs.map(([fg, bg, need = 4.5]) => [`${fg} on ${bg}`, ratio(value(fg), value(bg)), need]));
  }, []);
  return (
    <table className="kit-contrast" aria-label="Contrast">
      <tbody>{rows.map(([name, r, need]) => <tr key={name}><td>{name}</td><td>{r.toFixed(2)}:1</td><td>need {need}</td></tr>)}</tbody>
    </table>
  );
}

export const StyleSheet = {
  render: () => (
    <div className="kit-page">
      <h1 className="kit-title">Style sheet</h1>
      <p className="kit-note">The token set, type, shape and the main controls.</p>
      <section className="kit-box" aria-label="Colour tokens">
        <h2>Colour tokens</h2>
        <div className="kit-swatches">
          {ColourTokens.map((name) => <span key={name} className="kit-swatch" style={{ backgroundColor: `var(--${name})` }}><code>{name}</code></span>)}
        </div>
      </section>
      <div className="kit-grid">
        <section className="kit-box" aria-label="Type">
          <h2>Type</h2>
          <p className="kit-t-title">Harbor Inn, Evening</p>
          <p className="kit-t-story">The rain drums on the shutters.</p>
          <p className="kit-t-ui">UI text: Accept, Decline, Settings</p>
          <p className="kit-t-small">Small muted text, 14 px minimum</p>
        </section>
        <section className="kit-box" aria-label="Buttons and chips">
          <h2>Buttons and chips</h2>
          <div className="kit-row">
            <Button variant="primary">Primary</Button><Button>Secondary</Button><Button variant="quiet">Quiet</Button>
            <Button variant="danger">Danger</Button><Button disabled>Disabled</Button>
          </div>
          <div className="kit-row"><Chip tone="pending">3 pending changes</Chip><Chip tone="stale">Out of date</Chip></div>
          <div className="kit-row"><Chip tone="warning">Skipped</Chip><Badge tone="ai">AI</Badge><Badge>pinned</Badge></div>
          <div className="kit-row"><Button className="kit-focus">Focus ring</Button></div>
        </section>
        <section className="kit-box" aria-label="Radius and elevation">
          <h2>Radius s / m / l</h2>
          <div className="kit-row"><i className="kit-rad kit-rad--s" /><i className="kit-rad kit-rad--m" /><i className="kit-rad kit-rad--l" /></div>
          <h2>Elevation 1 / 2 / 3</h2>
          <div className="kit-row"><i className="kit-elev kit-elev--1" /><i className="kit-elev kit-elev--2" /><i className="kit-elev kit-elev--3" /></div>
        </section>
        <section className="kit-box" aria-label="Contrast table">
          <h2>Contrast (computed)</h2>
          <ContrastTable />
        </section>
      </div>
      <section className="kit-box" aria-label="Icons">
        <h2>Icons</h2>
        <div className="kit-row">{Object.keys(MockupIcons).map((name) => <span key={name} className="kit-icon"><Icon name={name} /><code>{name}</code></span>)}</div>
      </section>
    </div>
  ),
};
