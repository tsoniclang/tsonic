import { attr, native } from "lang:attributes";
export { type Register, suspend, background } from "./tasks/subscription";

// Offer the original report on this thread without unwinding the dispatch loop.
attr(
    native({
        runtime: "task.uncaught",
        thread: "program",
        executor: "caller",
        requires: "nothing",
        reenters: true,
        fails: false,
    }),
    { error: native({ keeps: true }) },
);
export declare function uncaught(error: owned<Error>): void;

// Drain in insertion order before the next timer callback.
attr(native({ thread: "program", executor: "caller", requires: "nothing", reenters: false, fails: true }), {
    callback: native({ keeps: true, calls: ["later"], accepts: "native" }),
});
export declare function microtask(callback: owned<() => void>): void;
