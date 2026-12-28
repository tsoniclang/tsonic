import { nameAll } from "../../../bootstrap/statements.mjs";

// The hidden executor is a checked receiver, even when only a selected cleanup needs it.
export function addExecutor(api, project) {
    const text = `import { once } from "lang:ownership";
        export declare class Executor { enter(this: Executor, job: owned<once<() => void>>): void; }`;
    const input = { executor: "receiver", accepts: "passes", calls: ["during"], keeps: false };
    const facts = { fails: true, reenters: true, thread: "any", requires: "nothing", receiver: { escapes: "no" }, inputs: [input] };
    api.addModule(project, "driver", "executor.ts", Buffer.from(text));
    nameAll(api, project, { instance: "driver", module: "executor.ts" }, text, [
        { name: "Executor", id: "driver-class", facts: { category: "owner", release: "platform" } },
        { name: "Executor.enter", id: "driver-enter", facts },
    ]);
    api.addDriver(project, "executor", "driver", "executor.ts", "Executor");
}
