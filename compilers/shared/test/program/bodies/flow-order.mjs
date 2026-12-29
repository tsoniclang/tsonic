import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { flows, scenarios } from "./flow-cases.mjs";
import { execution } from "./execution.mjs";

class Script {
    log = [];
    constructor(runtime, { inputs, requests, ready, deferReady, xs }) {
        this.runtime = runtime;
        this.requests = requests;
        this.ready = ready;
        this.deferReady = deferReady;
        this.inputs = xs ? [xs.slice()] : (inputs ?? []);
    }
    invoke(target, args) {
        const name = this.runtime.names[target.position];
        const result = this.runtime.call(target, args);
        assert.ok("returned" in result);
        if (name === "more" || name === "keep") {
            this.log.push(name + " " + result.returned);
        } else if (name === "f") {
            this.log.push(name + " " + args.join(" "));
        } else {
            this.log.push(name);
        }
        return name === "step" ? { result: result.returned } : result.returned;
    }
    request() {
        if (this.requests === 0) {
            this.log.push("close");
            return false;
        }
        assert.ok(this.requests > 0);
        this.requests--;
        this.log.push("request");
        return true;
    }
    check(index, length) {
        this.log.push("check " + index);
        return index < length;
    }
    complete(result) {
        if (result.closed) {
            this.log.push("closed");
        } else if (result.raised) {
            this.log.push("raise " + result.raised);
        } else {
            this.log.push(result.returned === undefined ? "return" : "return " + result.returned);
        }
        assert.equal(this.requests ?? 0, 0);
        return this.log;
    }
}

export function compareFlow(api, entry) {
    const project = projectOf({ library: true, source: flows[entry], ambient: { app: ["lang:all"] } });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    assert.deepEqual(diagnostics, []);
    const id = assembly.program.rows.entries.rows.find(row => row.name === entry).instance;
    const proof = execution(api, assembly, null);
    const selected = execution(api, assembly, api.textSelection(assembly, entry));
    for (const { expected, ...scenario } of scenarios.filter(x => x.entry === entry)) {
        const left = new Script(proof, scenario),
            right = new Script(selected, scenario);
        const verified = left.complete(proof.run(id, left));
        const tree = right.complete(selected.run(id, right));
        assert.deepEqual(verified, expected, "proof " + JSON.stringify(scenario));
        assert.deepEqual(tree, expected, "selected " + JSON.stringify(scenario));
    }
}
