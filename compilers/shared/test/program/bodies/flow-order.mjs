import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { flows, scenarios } from "./flow-cases.mjs";
import { selectedFlow } from "./selected-flow.mjs";
import { verifiedFlow } from "./verified-flow.mjs";

class Script {
    log = [];
    constructor({ more, keep, requests, ready, xs }) {
        this.more = more?.slice();
        this.keep = keep?.slice();
        this.requests = requests;
        this.ready = ready;
        this.inputs = xs ? [xs.slice()] : [];
    }
    invoke(name, args) {
        switch (name) {
            case "more":
            case "keep": {
                assert.ok(this[name].length, "unexpected " + name);
                const value = this[name].shift();
                this.log.push(name + " " + value);
                return value;
            }
            case "finish":
            case "tick":
                this.log.push(name);
                return;
            case "next":
                this.log.push(name);
                return 0;
            case "step":
                this.log.push(name);
                return { result: 1 };
            case "f":
                this.log.push("f " + args.join(" "));
                return args[0] + args[1];
            default:
                assert.fail("unexpected flow call " + name);
        }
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
        assert.equal(this.more?.length ?? 0, 0);
        assert.equal(this.keep?.length ?? 0, 0);
        assert.equal(this.requests ?? 0, 0);
        return this.log;
    }
}

export function compareFlow(api, entry) {
    const project = projectOf({ library: true, source: flows[entry], ambient: { app: ["lang:all"] } });
    const { assembly, diagnostics } = api.checkSource(build(api, project));
    assert.deepEqual(diagnostics, []);
    const proof = api.entryCode(assembly);
    const { instances, constants } = assembly.program.rows;
    const names = instances.facts.map(row => row.name);
    const literal = id => constants.rows[id.position].value.value.bits.word3;
    const selected = api.textBody(api.textSelection(assembly, entry), entry, null);
    for (const { expected, ...scenario } of scenarios.filter(x => x.entry === entry)) {
        const left = new Script(scenario),
            right = new Script(scenario);
        const verified = left.complete(verifiedFlow(api, proof, names, literal, left));
        const tree = right.complete(selectedFlow(api, selected, names, literal, right));
        assert.deepEqual(verified, expected, "proof " + JSON.stringify(scenario));
        assert.deepEqual(tree, expected, "selected " + JSON.stringify(scenario));
    }
}
