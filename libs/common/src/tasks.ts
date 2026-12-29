import { attr, native } from "lang:attributes";
export { type Register, suspend, background } from "./tasks/subscription";

export { uncaught } from "./executor/loop";

// Drain in insertion order before the next timer callback.
attr(native({ thread: "program", executor: "caller", requires: "nothing", reenters: false, fails: true }), {
    callback: native({ keeps: true, calls: ["later"], accepts: "native" }),
});
export declare function microtask(callback: owned<() => void>): void;
