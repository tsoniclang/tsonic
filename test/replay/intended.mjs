// Intended differences from 0.2.0. `reason` names the entry of a list: the appendix of docs/design/lld/08-tests.md by its number,
// or section 11 of spec/current/HLD.md in tsonic by its first words. `expected` makes the outcome of the new compiler
// from the recorded one.
import { program } from "../../command/reader.mjs";

const target = entry => ({ document: "docs/design/lld/08-tests.md", entry });
const frontend = entry => ({ document: "tsonic/spec/current/HLD.md", entry });
const output = (...lines) => ({ runs: [{ status: 0, output: lines.join("\n") + "\n", error: null }] });
const refused = (code, ...places) => () => ({ result: "refused", diagnostics: places.map(place => ({ code, place })) });

// 0.2.0 refused these programs only because of what a file said about a provider.
const accepted = (profile, launcher, entries, source, names) => () => ({ result: "accepted", runs: [], manifest: {
    target: "js", program: program(), profile, start: launcher, exports: entries.map(([name, ...parameters]) => ({ module: "module0.mjs", ...launcher === null ? { types: "module0.d.ts" } : {}, name, parameters, result: "Direct" })),
    bindings: names.map(name => ({ id: "project/" + source + ".ts#" + name, name, specifier: "../" + source + ".mjs" })),
} });
const events = profile => accepted(profile, "start.mjs", [["main"]], "events", ["observe", "closed"]);
const foreign = accepted("Node", null, [["amend", "Direct", "Direct"], ["locate", "Direct"], ["now", "Direct"], ["later", "Direct"]],
    "foreign", ["write", "address", "call", "register"]);
const locks = [["create", "Direct"], ["flag"], ["mark", "Direct", "Direct"], ["observe", "Direct"], ["hold", "Direct", "Direct"], ["update", "Direct", "Direct"],
    ["pair", "Direct", "Direct"]];

export const intended = [
    { name: "worker-locks/nonworker-locking-and-unsupported-worker", reason: target(9), expected: accepted("Node", null, locks, "", []) },
    { name: "worker-locks/nonworker-locking-and-unsupported-worker-2", reason: target(9), expected: accepted("NodeWorker", null, [["build"]], "", []) },
    {
        // It expects the main thread to refuse the lock.
        name: "worker-locks/a-contending-worker-reaches-the-wait-wakes", reason: target(9),
        expected: recorded => ({ ...recorded, runs: [{ status: 1, output: "", error: "AssertionError [ERR_ASSERTION]: Missing expected exception." }] }),
    },
    // Their native file refuses the main thread.
    ...[["integration/start/worker-cleans-up-before-propagating-the", 1], ["integration/start/worker-loads-silently-and-runs-once", 2]].map(([name, last]) => ({
        name, reason: target(9),
        expected: recorded => ({ ...recorded, runs: recorded.runs.with(last, { status: 1, output: "", error: "Error: worker only" }) }),
    })),
    {
        name: "closing/a-finalizer-of-a-sequence-fails-inside-a-handler", reason: target(1),
        expected: recorded => ({ ...recorded, ...output(
            '{"value":10,"done":false} []', '{"done":true} [2,1]', '{"done":true} []',
            '{"value":10,"done":false} []', '{"value":20,"done":false} [2]', '{"done":true} [4,1]',
            '{"value":10,"done":false} []', "ZeroDivisor [2,1]", '{"done":true} []',
            '{"value":10,"done":false} []', '{"value":20,"done":false} [2,3]', '{"done":true} [4,1]') }),
    },
    {
        name: "closing/a-finalizer-of-a-task-fails-inside-a-handler", reason: target(1),
        expected: recorded => ({ ...recorded, ...output(
            "null [2,1]", "null []", '{"ok":true,"value":30} [2,4,1]',
            "ZeroDivisor [2,1]", "null []", '{"ok":true,"value":30} [2,3,4,1]') }),
    },
    {
        // It compares two results by identity and then changes a readonly field.
        name: "cost/private-constants-stay-inside-field-comparisons", reason: target(4),
        expected: recorded => ({ ...recorded, runs: [{ status: 1, output: "",
            error: 'AssertionError [ERR_ASSERTION]: Expected "actual" not to be reference-equal to "expected":' }] }),
    },
    { name: "integration/source/missing-provider", reason: target(5), expected: refused("JS_PROVIDER", "events.ts:1:1", "events.ts:2:1") },
    { name: "integration/source/declared", reason: target(5), expected: events("Node") },
    { name: "integration/source/native", reason: target(5), expected: events("Node") },
    { name: "integration/source/worker", reason: target(5), expected: events("NodeWorker") },
    ...["abi", "artifact", "dependency", "import", "inert", "profile", "revision"].map(what =>
        ({ name: "foreign/refusals/" + what, reason: target(5), expected: foreign })),
    {
        name: "foreign/refusals/unavailable", reason: target(5),
        expected: refused("JS_PROVIDER", "foreign.ts:1:1", "foreign.ts:2:1", "foreign.ts:3:1", "foreign.ts:4:1"),
    },
    { name: "examples/driver/points-to-unknown-escapes-and-the-first", reason: frontend("`return` with its value on the next line"), expected: refused("SYN11", "main.ts:2:5") },
    { name: "examples/driver/points-to-unknown-escapes-and-the-first-2", reason: frontend("`return` with its value on the next line"), expected: refused("SYN12", "main.ts:3:3") },
    {
        name: "language/type-error-together-with-an-ownership-error",
        reason: frontend("A function with a type error"), expected: refused("BODY02", "main.ts:11:26"),
    },
    {
        name: "language/generic-requirement-that-becomes-nullable", reason: frontend("A class can implement a generic requirement"),
        expected: () => ({ result: "accepted", manifest: {
            target: "js", program: program(), profile: "Node", start: null, bindings: [],
            exports: [{ module: "module0.mjs", types: "module0.d.ts", name: "read", parameters: ["Direct"], result: "Direct" }],
        }, ...output("42") }),
    },
    {
        name: "limits/evaluation-bytes", reason: frontend("Copying a number in an evaluation charges no bytes"),
        expected: () => ({ result: "limited", dimension: "evaluationSteps" }),
    },
    {
        name: "language/releasable-arm-moved-out-of-a-union", reason: frontend("Moving a releasable arm out of a union"),
        expected: recorded => ({ ...recorded, ...output("5 1") }),
    },
];
