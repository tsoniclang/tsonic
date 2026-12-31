import { readFileSync } from "node:fs";

// Part 0, Scheduling and lifetime. Run each entry in an empty directory with
// the target's node library. A timeout is a failure, including on rejection.
// A pending save gets permission to complete from the listener. No timer race
// decides the order. A target may also check its own close and handler trace.
function entry(handled, main) {
    const subscribe = handled
        ? `
    const signal = gate.clone();
    onUnhandledRejection(move((message: string): void => {
        appendFileSync("trace", "accepted\\n");
        signal.value.ready.store(true);
    }));
    const second = gate.clone();
    onUncaughtException(move((message: string, code: string): void => {
        appendFileSync("trace", "accepted\\n");
        second.value.ready.store(true);
    }));`
        : "";
    return `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { clone } from "lang:ownership";
import { appendFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
${handled ? 'import { onUnhandledRejection, onUncaughtException } from "node:process";' : ""}
class Gate {
    ready: Atomic<boolean>;
    constructor() { this.ready = new Atomic<boolean>(false); }
}
async function failLater(): Task<void> {
    await setImmediate();
    appendFileSync("trace", "failed\\n");
    throw new Error("shutdown");
}
async function saveLater(gate: owned<Arc<Gate>>): Task<void> {
    appendFileSync("trace", "saving\\n");
    while (!gate.value.ready.load()) await setImmediate();
    appendFileSync("trace", "saved\\n");
}
export ${main ? "async " : ""}function main(): ${main ? "Task<void>" : "void"} {
    const gate = new Arc<Gate>(new Gate());${subscribe}
    ${main ? "saveLater(move(gate));\n    await failLater();" : "failLater();\n    saveLater(move(gate));"}
}
`;
}

const status = name =>
    readFileSync(new URL("../../../tests/programs/exit-status/" + name + ".tsonic.ts", import.meta.url), "utf8");

export const shutdown = [
    { name: "exit-status", source: status("main"), code: 3, trace: "returned\n" },
    { name: "exit-status-async", source: status("async"), code: 3, trace: "resumed\n" },
    { name: "exit-status-failure", source: status("failure"), code: 1, trace: "failed\n", error: "Error: shutdown" },
    { name: "accepted-background", source: entry(true, false), code: 0, trace: "saving\nfailed\naccepted\nsaved\n" },
    {
        name: "unaccepted-background",
        source: entry(false, false),
        code: 1,
        trace: "saving\nfailed\n",
        error: "Error: shutdown",
    },
    { name: "accepted-main", source: entry(true, true), code: 0, trace: "saving\nfailed\naccepted\nsaved\n" },
    {
        name: "unaccepted-main",
        source: entry(false, true),
        code: 1,
        trace: "saving\nfailed\n",
        error: "Error: shutdown",
    },
];
