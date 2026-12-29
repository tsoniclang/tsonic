// Part 9 §6. Run each source with common and node in a fresh folder. Compare
// the exact trace and exit status. A stuck wait is a failure. The unreferenced
// timer has no competing deadline. Only the live task can keep it running.
function entry({ initial, change, signal = false, awaited = false, fail = false }) {
    const predicate =
        initial === undefined
            ? ""
            : `,
        move((): boolean => {
            if (threadId() !== owner) throw new Error("foreign question");
            if (retired.value.load()) throw new Error("late question");
            ${fail ? 'throw new Error("question");' : "return state.value.load();"}
        })`;
    const update =
        change === undefined
            ? ""
            : `
    const next = flag.clone();
    microtask(move((): void => {
        next.value.store(${change});
        trace("changed");
    }));`;
    return `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { clone } from "lang:ownership";
import { suspend, background, microtask } from "common:tasks";
import { appendFileSync } from "node:fs";
import { threadId } from "node:worker_threads";
import { setImmediate, TimerOptions } from "node:timers/promises";

type Resume = (error: owned<Error | null>) => void;
function trace(text: string): void { appendFileSync("trace", text + "\\n"); }

async function later(resume: owned<Resume>): Task<void> {
    let options = new TimerOptions();
    options.ref = ${awaited};
    await setImmediate(options);
    trace("signal");
    resume(null);
}

function register(resume: owned<Resume>): void {
    trace("register");
    ${signal ? "background(later(move(resume)));" : ""}
}

function pause(): Task<void> {
    const owner = threadId();
    const flag = new Arc<Atomic<boolean>>(new Atomic<boolean>(${initial ?? true}));
    const done = new Arc<Atomic<boolean>>(new Atomic<boolean>(false));
    const retired = done.clone();
    const state = flag.clone();
    const task = suspend(register,
        move((): void => {
            if (threadId() !== owner) throw new Error("foreign detach");
            done.value.store(true);
            trace("detach");
        })${predicate});
    trace("returned");${update}
    return move(task);
}

async function observe(): Task<void> {
    try {
        await pause();
        trace("complete");
    } catch (error) {
        trace(error.message);
    }
}

export ${awaited ? "async function main(): Task<void> { await observe(); }" : "function main(): void { background(observe()); }"}
`;
}

function example(name, options, ...events) {
    return { name, source: entry(options), code: 0, trace: ["register", "returned", ...events, ""].join("\n") };
}

export const suspension = [
    example("suspend-default", { signal: true }, "signal", "detach", "complete"),
    example("suspend-unreferenced", { initial: false }, "detach"),
    example("suspend-unref", { initial: true, change: false }, "changed", "detach"),
    example("suspend-ref", { initial: false, change: true, signal: true }, "changed", "signal", "detach", "complete"),
    example("suspend-awaited", { initial: false, signal: true, awaited: true }, "signal", "detach", "complete"),
    example("suspend-question-failure", { initial: true, fail: true }, "detach", "question"),
];
