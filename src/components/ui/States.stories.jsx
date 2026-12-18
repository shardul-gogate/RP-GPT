import { EmptyState, LoadingState, ErrorState } from "./States";

export default { title: "UI/States", parameters: { layout: "padded" }, decorators: [(Story) => <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}><Story /></div>] };
export const Empty = { render: () => <EmptyState>Nothing to review.</EmptyState> };
export const Loading = { render: () => <LoadingState>Loading the world…</LoadingState> };
export const Error = { render: () => <ErrorState message="Could not load the changes" onRetry={() => {}} /> };
