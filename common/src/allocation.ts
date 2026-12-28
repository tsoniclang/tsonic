// Copies identify a single allocation. They never copy or end its contents.
// The caller must keep it alive for every loan and release exactly once.
// The returned owner carries every original cleanup duty.
export { Allocation } from "platform:allocation";
