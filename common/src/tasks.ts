export { suspend, background } from "./tasks/subscription";

// Offer the original report on this thread without unwinding the dispatch loop.
export declare function uncaught(error: owned<Error>): void;

// Drain in insertion order before the next timer callback.
export declare function microtask(callback: owned<() => void>): void;
