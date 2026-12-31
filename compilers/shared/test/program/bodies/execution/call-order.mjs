import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";
import { execution } from "./execution.mjs";
import { nested } from "../damage.mjs";
import { runVerified } from "./verified/order.mjs";
import { runSelected } from "./selected/order.mjs";

// Observe acquisition and release independently of either walker's result.
class Calls {
    constructor(runtime) {
        this.runtime = runtime;
    }

    events = [];
    held = new Set();

    invoke(target, args) {
        const name = this.runtime.names[target.position];
        this.events.push("call " + name);
        const result = this.runtime.call(target, args, file => this.release(file, "callee"));
        if (result.returned?.fields) {
            this.held.add(result.returned);
        }
        return result;
    }

    release(file, owner) {
        assert.ok(this.held.delete(file), "ending an unknown or previously ended file");
        this.events.push("end " + owner);
    }

    end(file, type, hook) {
        this.release(file, "caller");
        return this.runtime.endFile(file, type, hook);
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
    const selected = api.textSelection(assembly, "run");
    const body = api.textBody(selected, "run", null);
    const proofFiles = execution(api, assembly, null);
    const selectedFiles = execution(api, assembly, selected);
    const expected = cases.map(([inputs, events, result]) => ({ inputs, events, result }));
    const proof = cases.map(([inputs]) => ({
        inputs,
        ...observe(proofFiles, calls => runVerified(verified, inputs, calls)),
    }));
    assert.deepEqual(proof, expected, "verified nested calls");
    const tree = cases.map(([inputs]) => ({
        inputs,
        ...observe(selectedFiles, calls => runSelected(api, body, inputs, calls)),
    }));
    assert.deepEqual(tree, expected, "selected nested calls");
}
