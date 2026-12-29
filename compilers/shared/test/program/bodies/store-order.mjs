import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { selectedStores } from "./selected-stores.mjs";
import { verifiedStores } from "./verified-stores.mjs";

// Each execution gets separate storage and fresh resource identities. Only
// the source-level primitive behavior and the explicit inputs are shared.
class Environment {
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

    invoke(name, args) {
        this.events.push("call " + name);
        if (name === "open") {
            assert.equal(args.length, 1);
            const sequence = { sequence: this.opened++ === 0 ? "old" : "fresh", fail: Boolean(args[0]) };
            this.held.add(sequence);
            return sequence;
        }
        assert.equal(args.length, 0);
        const values = { f: 4, g: 5, h: 6, mark: 8 };
        assert.ok(Object.hasOwn(values, name), name);
        return values[name];
    }

    end(value) {
        if (!value?.sequence) {
            return null;
        }
        assert.ok(this.held.delete(value), "unknown or already closed sequence");
        const site = "end " + value.sequence;
        this.events.push(site);
        return value.fail ? this.fail(site, value.sequence) : null;
    }

    install(name) {
        this.events.push("install " + name);
    }
}

function execute(run) {
    const env = new Environment();
    const result = run(env);
    assert.equal(env.held.size, 0, "unclosed sequence");
    return { events: env.events, decisions: env.decisions, faults: env.faults, result };
}

export function compareStores(api, fixture) {
    const { assembly, diagnostics } = api.checkSource(build(api, projectOf(fixture.content)));
    assert.deepEqual(diagnostics, []);
    const proof = api.entryCode(assembly);
    const names = assembly.program.rows.instances.facts.map(row => row.name);
    const constants = assembly.program.rows.constants.rows;
    // The only literals in these programs are small natural numbers and false.
    const literal = id => {
        const { word0, word1, word2, word3 } = constants[id.position].value.value.bits;
        assert.deepEqual([word0, word1, word2], [0, 0, 0]);
        return word3;
    };
    const selection = api.textSelection(assembly, fixture.entry);
    const body = api.textBody(selection, fixture.entry, null);
    for (const { inputs, schedule, ...expected } of fixture.scenarios) {
        assert.deepEqual(schedule, []);
        const verified = execute(env => verifiedStores(api, proof, names, literal, inputs, env));
        assert.deepEqual(verified, expected, "verified " + fixture.entry + " " + inputs);
        const selected = execute(env => selectedStores(api, body, names, literal, inputs, env));
        assert.deepEqual(selected, expected, "selected " + fixture.entry + " " + inputs);
    }
}
