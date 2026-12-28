// Copies identify a single allocation. They never copy or end its contents.
// The caller must keep it alive for every loan and dispose exactly once.
export { Allocation } from "platform:allocation";
