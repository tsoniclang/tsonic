import { addLaunch } from "./jobs.mjs";

// The hidden executor is a checked receiver, even when only a selected cleanup needs it.
export function addExecutor(api, project) {
    addLaunch(api, project);
    const text = `import { once } from "lang:ownership";
        import { attr, native } from "lang:attributes";
        attr(native({ category: "owner", release: "platform" }), {
            enter: [native({ fails: true, reenters: true, thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
                { job: native({ executor: "receiver", accepts: "passes", calls: ["during"], keeps: false }) }]
        });
        export declare class Executor { enter(this: Executor, job: owned<once<() => void>>): void; }`;
    api.addModule(project, "driver", "executor.ts", Buffer.from(text));
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
}
