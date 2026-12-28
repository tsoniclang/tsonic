import { attr, native } from "lang:attributes";
import { Clone, Send, Sync } from "lang:capabilities";

// Publish a single owner per scope and closed type. Clone outside the registry
// lock. Recursion fails before waiting. A failed factory resets the slot.
export class ProcessScope {}
export class ThreadScope {}
export class ExecutorScope {}

export const process = new ProcessScope();
export const thread = new ThreadScope();
export const executor = new ExecutorScope();

attr(native({ runtime: "process.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "any", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function processState<T extends Clone & Send & Sync>(make: owned<() => T>): T;

attr(native({ runtime: "thread.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "any", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function threadState<T extends Clone>(make: owned<() => T>): T;

attr(native({ runtime: "loop.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "program", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function executorState<T extends Clone>(make: owned<() => T>): T;

export function slot<T extends Clone & Send & Sync>(scope: ProcessScope, make: owned<() => T>): T {
    return processState<T>(move(make));
}

export function slot<T extends Clone>(scope: ThreadScope, make: owned<() => T>): T {
    return threadState<T>(move(make));
}

export function slot<T extends Clone>(scope: ExecutorScope, make: owned<() => T>): T {
    return executorState<T>(move(make));
}

attr(native({ runtime: "loop.idle", thread: "program", requires: "nothing", fails: false, reenters: false }));
export declare function idle(): int64;
