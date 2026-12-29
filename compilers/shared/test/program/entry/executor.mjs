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

export function addFrame(api, project, source = frameSource) {
    api.addModule(project, "driver", "frame.ts", Buffer.from(source));
    api.addModule(project, "driver", "public.ts", Buffer.from('export { accept as admit } from "./frame.js";'));
    api.addDriver(project, "frame", "driver", "public.ts", "admit");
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
        attr(native({ runtime: "task.uncaught", thread: "program", requires: "nothing", reenters: true, fails: false }), { error: native({ keeps: true }) });
        export declare function uncaught(error: owned<Error>): void;
        export function drive(job: owned<once<() => void>>): void { const e = open(); e.enter(move(job)); }
        export function drive(job: owned<once<() => Task<void>>>): void {
            const e = open();
            e.enter(move((): void => { job(); }));
        }`;
    api.addModule(project, "driver", "executor.ts", Buffer.from(text));
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
    api.addDriver(project, "uncaught", "driver", "executor.ts", "uncaught");
    api.addDriver(project, "launch", "driver", "executor.ts", "drive");
    addFrame(api, project);
    const checked = api.checkSource(project);
    assert.ok(checked.program, name + " " + JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
    return checked.program;
}
