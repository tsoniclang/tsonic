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

export function addFrame(api, project, source = frameSource, reporter = reportSource) {
    api.addModule(project, "driver", "frame.ts", Buffer.from(reporter === null ? source : source + "\n" + reporter));
    api.addModule(project, "driver", "public.ts", Buffer.from('export { accept as admit } from "./frame.js";'));
    api.addDriver(project, "frame", "driver", "public.ts", "admit");
    if (reporter !== null) {
        api.addDriver(project, "report", "driver", "frame.ts", "notify");
    }
}

export function addExecutor(api, project) {
    addLaunch(api, project);
    api.addModule(project, "driver", "executor.ts", Buffer.from(executor));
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
        export function drive(job: owned<once<() => void>>): void { const e = open(); e.enter(move(job)); }
        export function drive(job: owned<once<() => Task<void>>>): void {
            const e = open();
            e.enter(move((): void => { job(); }));
        }`;
    api.addModule(project, "driver", "executor.ts", Buffer.from(text));
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
    api.addDriver(project, "launch", "driver", "executor.ts", "drive");
    addFrame(api, project);
    const checked = api.checkSource(project);
    assert.ok(checked.program, name + " " + JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
    return checked.program;
}
