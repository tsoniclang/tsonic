import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";
import { execution } from "./execution.mjs";
import { selectedStores } from "./selected/stores.mjs";
import { verifiedStores } from "./verified/stores.mjs";

// Each execution gets separate storage and fresh resource identities. Only
// the source-level primitive behavior and the explicit inputs are shared.
class Environment {
    constructor(runtime) {
        this.runtime = runtime;
    }
    events = [];
    decisions = [];
    faults = [];
    held = new Set();
    opened = 0;

    branch(value) {
        assert.equal(typeof value, "boolean");
        this.decisions.push(value);
        return value;
    }

    spread(from) {
        assert.ok(from.name);
        this.events.push("spread " + from.name);
        return from.items.slice();
    }

    check(index, length) {
        const site = "check " + index;
        this.events.push(site);
        return index < length ? null : this.fail(site, "The index is out of range");
    }

    fail(site, raised) {
        this.events.push("fail " + site);
        this.faults.push(site);
        return { raised };
    }

    invoke(target, args) {
        const name = this.runtime.names[target.position];
        this.events.push("call " + name);
        const result = this.runtime.call(target, args);
        if ("raised" in result) {
            return this.fail("call " + name, result.raised);
        }
        const value = result.returned;
        if (typeof value?.close === "function") {
            value.sequence = this.opened++ === 0 ? "old" : "fresh";
        }
        if (value?.sequence || value?.fields) {
            this.held.add(value);
        }
        return result;
    }

    end(value, type, hook) {
        if (value?.fields) {
            assert.ok(this.held.delete(value), "unknown or already closed file");
            const site = "end " + value.fields[0];
            this.events.push(site);
            const error = this.runtime.endFile(value, type, hook);
            return error ? this.fail(site, error.raised) : null;
        }
        if (!value?.sequence) {
            return null;
        }
        assert.ok(this.held.delete(value), "unknown or already closed sequence");
        const site = "end " + value.sequence;
        this.events.push(site);
        const result = value.close();
        if (result.raised) {
            return this.fail(site, result.raised);
        }
        assert.ok(result.closed);
        return null;
    }

    install(name) {
        this.events.push("install " + name);
    }
}

function execute(runtime, run) {
    const env = new Environment(runtime);
    const result = run(env);
    assert.equal(env.held.size, 0, "unclosed sequence");
    return { events: env.events, decisions: env.decisions, faults: env.faults, result };
}

export function compareStores(api, fixture) {
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf(fixture.content)));
    assert.deepEqual(diagnostics, []);
    const proof = api.entryCode(assembly);
    const verifiedCalls = execution(api, assembly, null);
    const constants = assembly.program.rows.constants.rows;
    // The only literals in these programs are small natural numbers and false.
    const literal = id => {
        const { word0, word1, word2, word3 } = constants[id.position].value.value.bits;
        assert.deepEqual([word0, word1, word2], [0, 0, 0]);
        return word3;
    };
    const selection = api.textSelection(assembly, fixture.entry);
    const selectedCalls = execution(api, assembly, selection);
    const body = api.textBody(selection, fixture.entry, null);
    for (const { inputs, schedule, ...expected } of fixture.scenarios) {
        assert.deepEqual(schedule, []);
        const verified = execute(verifiedCalls, env => verifiedStores(api, proof, literal, inputs, env));
        assert.deepEqual(verified, expected, "verified " + fixture.entry + " " + inputs);
        const selected = execute(selectedCalls, env => selectedStores(api, body, literal, inputs, env));
        assert.deepEqual(selected, expected, "selected " + fixture.entry + " " + inputs);
    }
}
