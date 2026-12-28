import { attr, native } from "lang:attributes";
import { Sendable, Shareable } from "lang:capabilities";

class ProcessScope {}
class ThreadScope {}
class ExecutorScope {}

export const process = new ProcessScope();
export const thread = new ThreadScope();
export const executor = new ExecutorScope();

attr(native({ runtime: "process.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "any", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function processState<T extends Sendable & Shareable>(make: owned<() => T>): Shared<T>;

attr(native({ runtime: "thread.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "any", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function threadState<T>(make: owned<() => T>): Shared<T>;

attr(native({ runtime: "loop.slot", callsThroughResult: "none", types: [{ takes: "any" }],
    fails: true, reenters: true, thread: "program", requires: "nothing" }),
    { make: native({ keeps: false, calls: ["during"], accepts: "passes" }) });
declare function executorState<T>(make: owned<() => T>): Shared<T>;

export function slot<T extends Sendable & Shareable>(scope: ProcessScope, make: owned<() => T>): Shared<T> {
    return processState<T>(move(make));
}

export function slot<T>(scope: ThreadScope, make: owned<() => T>): Shared<T> {
    return threadState<T>(move(make));
}

export function slot<T>(scope: ExecutorScope, make: owned<() => T>): Shared<T> {
    return executorState<T>(move(make));
}

attr(native({ runtime: "loop.idle", fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function idle(): int64;
