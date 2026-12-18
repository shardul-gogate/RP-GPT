import { Tabs } from "./Tabs";

export default { title: "UI/Tabs", parameters: { layout: "padded" } };
const tabs = [{ id: "all", label: "All" }, { id: "character", label: "Characters" }, { id: "location", label: "Locations" }, { id: "byte", label: "Story Bytes" }];
const noop = () => {};

export const FirstSelected = { render: () => <Tabs label="Plot point types" idPrefix="s1" tabs={tabs} value="all" onChange={noop} /> };
export const MiddleSelected = { render: () => <Tabs label="Plot point types" idPrefix="s2" tabs={tabs} value="location" onChange={noop} /> };
export const WithDisabled = { render: () => <Tabs label="Plot point types" idPrefix="s3" tabs={tabs.map((t) => (t.id === "byte" ? { ...t, disabled: true } : t))} value="all" onChange={noop} /> };
