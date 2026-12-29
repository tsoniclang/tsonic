import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { fileExecution } from "./scope-order.mjs";
import { nested } from "./damage.mjs";
import { runVerified } from "./verified-order.mjs";
import { runSelected } from "./selected-order.mjs";

// The callees are the boundary of the experiment. Each walker gets a fresh
// environment. Neither walker can ask which order the fixture expects.
class Calls {
    constructor(files) {
        this.files = files;
    }

    events = [];
    held = new Set();

    invoke(name, args) {
        this.events.push("call " + name);
        const [first, second] = args;
        switch (name) {
            case "load": {
                if (first === 0) {
                    return { raised: "load" };
                }
                const file = { n: first };
                this.held.add(file);
                return { returned: file };
            }
            case "parse":
                return first === 0 ? { raised: "parse" } : { returned: first };
            case "save": {
                const result = second === 1 ? { raised: "save" } : { returned: first.n };
                return this.end(first, "callee") ?? result;
            }
            default:
                assert.fail("unexpected call " + name);
        }
    }

    end(file, owner, hook) {
        assert.ok(this.held.delete(file), "ending an unknown or previously ended file");
        this.events.push("end " + owner);
        return this.files.end(file.n, hook);
    }
}

const cases = [
    [[0, 0], ["call load"], { raised: "load" }],
    [[1, 0], ["call load", "call parse", "end caller"], { raised: "parse" }],
    [[2, 0], ["call load", "call parse", "end caller"], { raised: "close" }],
    [[1, 1], ["call load", "call parse", "call save", "end callee"], { raised: "save" }],
    [[2, 1], ["call load", "call parse", "call save", "end callee"], { raised: "close" }],
    [[2, 8], ["call load", "call parse", "call save", "end callee"], { raised: "close" }],
    [[7, 8], ["call load", "call parse", "call save", "end callee"], { returned: 7 }],
];

function observe(files, run) {
    const calls = new Calls(files);
    const result = run(calls);
    assert.equal(calls.held.size, 0, "file outlived the operation");
    return { events: calls.events, result };
}

export function compareCalls(api) {
    const project = projectOf({ library: true, boundary: true, source: nested, ambient: { app: ["lang:all"] } });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    assert.deepEqual(diagnostics, []);
    const verified = api.entryCode(assembly);
    const names = assembly.program.rows.instances.facts.map(row => row.name);
    const selected = api.textSelection(assembly, "run");
    const body = api.textBody(selected, "run", null);
    const targets = new Map();
    for (const name of ["load", "parse", "save"]) {
        const target = api.textBody(selected, name, null);
        assert.equal(api.variantBody(target.id), "Instance");
        targets.set(target.id.value.position, name);
    }
    const proofFiles = fileExecution(api, assembly, null);
    const selectedFiles = fileExecution(api, assembly, selected);
    for (const [inputs, events, result] of cases) {
        const expected = { events, result };
        const proof = observe(proofFiles, calls => runVerified(verified, names, inputs, calls));
        const tree = observe(selectedFiles, calls => runSelected(api, body, targets, inputs, calls));
        assert.deepEqual(proof, expected, "verified " + inputs);
        assert.deepEqual(tree, expected, "selected " + inputs);
    }
}
