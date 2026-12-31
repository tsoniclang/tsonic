import assert from "node:assert/strict";
import { addLaunch } from "./jobs.mjs";

// The hidden executor is a checked receiver, even when only a selected cleanup needs it.
const executor = `import { once, move, owned } from "lang:ownership";
        import { attr, native } from "lang:attributes";
        attr(native({ category: "owner", release: "platform" }), {
            enter: [native({ fails: true, reenters: true, thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
                { job: native({ executor: "receiver", accepts: "passes", calls: ["during"], keeps: false }) }]
        });
        export declare class Executor { enter(this: Executor, job: owned<once<() => void>>): void; }`;

export const frameSource = `
    import { Send } from "lang:capabilities";
    type Action = () => void;
    type Notice = Action & Send;
    type Rights = { wake: Notice; stop: Action };
    export function accept(poll: owned<() => boolean | null>, end: owned<Action>, independent: boolean): origins<Rights, never> {
        const wake: Notice = (): void => {};
        return { wake: move(wake), stop: (): void => {} };
    }`;

export const reportSource = "export function notify(error: owned<Error>, task: boolean): void {}";

// Native case clients run one case at a time. The owner thread polls after
// admission and retires a ticket before calling end. Only wake crosses threads.
// Poll returns 1 for complete, 0 for a local wait and -1 for a foreign wait.
export const caseFrame = `
    import { Send } from "lang:capabilities";
    import { attr, native } from "lang:attributes";

    type Action = () => void;
    type Notice = Action & Send;
    type Rights = { wake: Notice; stop: Action };

    attr(native({ fails: true, reenters: false, thread: "any", executor: "caller", requires: "nothing" }), {
        poll: native({ keeps: true, calls: ["later", "repeated"], accepts: "native" }),
        end: native({ keeps: true, calls: ["later"], accepts: "native" })
    });
    declare function registerFrame(poll: owned<() => int32>, end: owned<Action>, independent: boolean): int32;

    attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
    declare function wakeFrame(ticket: int32): void;

    attr(native({ fails: true, reenters: true, thread: "any", executor: "caller", requires: "nothing" }));
    declare function stopFrame(ticket: int32): void;

    export function accept(poll: owned<() => boolean | null>, end: owned<Action>, independent: boolean): origins<Rights, never> {
        const ticket = registerFrame(move((): int32 => {
            const done = poll();
            if (done === null) { return -1; }
            if (done) { return 1; }
            return 0;
        }), move(end), independent);
        const wake: Notice = move((): void => { wakeFrame(ticket); });
        return { wake: move(wake), stop: move((): void => { stopFrame(ticket); }) };
    }`;

export function addFrame(api, project, source = frameSource, reporter = reportSource, refuseStart = false) {
    api.addModule(project, "driver", "frame.ts", Buffer.from(reporter === null ? source : source + "\n" + reporter));
    const entry = refuseStart ? refusing : 'export { accept as admit } from "./frame.js";';
    api.addModule(project, "driver", "public.ts", Buffer.from(entry));
    api.addDriver(project, "frame", "driver", "public.ts", "admit");
    if (refuseStart) {
        api.mapModule(project, "driver", "case:events", "app", "boundary");
        api.addDriver(project, "report", "driver", "public.ts", "notify");
    } else if (reporter !== null) {
        api.addDriver(project, "report", "driver", "frame.ts", "notify");
    }
}

// Refuse only starts inside the program. Publication of the outer call
// still needs the ordinary driver to deliver its result to the test host.
const refusing = `
    import { Send } from "lang:capabilities";
    import { accept } from "./frame.js";
    import { record } from "case:events";
    type Action = () => void;
    type Rights = { wake: Action & Send; stop: Action };
    export function admit(poll: owned<() => boolean | null>, end: owned<Action>, independent: boolean): origins<Rights, never> {
        if (!independent) { throw new Error("start refused"); }
        return accept(move(poll), move(end), independent);
    }
    export function notify(error: owned<Error>, task: boolean): void {
        record(task && error.message === "start refused" ? 2 : -1);
    }`;

export function withCaseDriver(api, source) {
    return {
        ...api,
        installCaseDriver(project, refuseStart = false) {
            addFrame(api, project, source, refuseStart ? null : reportSource, refuseStart);
            addExecutor(api, project);
        },
    };
}

export function addExecutor(api, project, worker = true) {
    addLaunch(api, project, worker);
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
}

// A target supplies these roots after checking an ordinary program. Start on the
// executor created here so the entry cannot require its own calling executor.
export function withDriver(api, project, name) {
    const text =
        executor +
        `
        attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
        declare function open(): Executor;
        export function work(job: owned<once<() => void>>): void { const e = open(); e.enter(move(job)); }
        export function drive(job: owned<once<() => void>>): void { const e = open(); e.enter(move(job)); }
        export function drive(job: owned<once<() => Task<void>>>): void {
            const e = open();
            e.enter(move((): void => { job(); }));
        }`;
    api.addModule(project, "driver", "executor.ts", Buffer.from(text));
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
    api.addDriver(project, "launch", "driver", "executor.ts", "drive");
    api.addDriver(project, "worker", "driver", "executor.ts", "work");
    addFrame(api, project);
    const checked = api.checkSource(project);
    assert.ok(checked.assembly, name + " " + JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
    return checked.assembly;
}
