import TopAppBar from "../TopAppBar";

export default { title: "UI/TopBar", parameters: { layout: "padded" } };
const noop = () => {};
export const Grouped = { render: () => <TopAppBar saveHistory={noop} openSmallModal={noop} openLargeModal={noop} /> };
