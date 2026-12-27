import assert from "node:assert/strict";
import { test } from "node:test";
import { Mixed, Shared } from "./bodies.mjs";
import { evaluate } from "./evaluation.mjs";
import { load, Program } from "../program/build.mjs";
import { run } from "../program/run.mjs";

test.before(load);

// The first seed, and how many programs with six bodies each.
const start = Number(process.env.EVALUATE_SEED ?? 1), programs = Number(process.env.EVALUATE_PROGRAMS ?? 60);

function write(seed) {
    const program = new Program(), shared = new Shared(program), requests = [], callees = [], used = new Map();
    for (let index = 0; index < 6; index += 1) {
        const code = program.code(), body = new Mixed(shared, code, seed * 10 + index, index < 2 ? [] : callees.slice(0, 2)).body();
        const instance = code.done("body" + index, body.out);
        callees.push(instance);
        for (const [name, count] of body.used) used.set(name, (used.get(name) ?? 0) + count);
        for (let choice = 0; choice < 16; choice += 1) for (const guarded of [true, false]) {
            const name = "run" + index + "_" + choice + (guarded ? "" : "_raw");
            const request = shared.request(name, instance, [0, 1, 2, 3].map(bit => choice >> bit & 1), guarded);
            requests.push([name, request]);
            program.entry(name, request);
        }
    }
    return { program, requests, used };
}

// The events of a log. An element of a filled constant that is not listed is zero.
function events([stop, count, items, longCount, longs, floatCount, floats]) {
    const list = (count, items, zero) => Array.from({ length: count }, (_, at) => items.filled ? items.filled[at] ?? zero : items[at]);
    return [stop, ...list(count, items, 0), "longs", ...list(longCount, longs, 0n), "floats", ...list(floatCount, floats, 0)];
}
function executed(action) {
    try {
        const { stop, counted, items, longCount, longs, floatCount, floats } = action();
        return events([stop, counted, items, longCount, longs, floatCount, floats]);
    } catch (error) {
        // Anything else is a defect of the output.
        if (error.category === undefined && error.message !== "raised") throw error;
        return "escaped: " + (error.category ?? "Throw");
    }
}

test("random bodies give the same events, values and faults in the compiler and in Node", async t => {
    const kinds = new Map(), outcomes = new Map(), last = start + programs - 1;
    let requests = 0, steps = 0, inside = 0, outside = 0;
    t.diagnostic("seeds " + start + " to " + last);
    for (let seed = start; seed <= last; seed += 1) {
        const written = write(seed);
        let time = performance.now();
        const wanted = written.requests.map(([name, instance]) => {
            try { return evaluate(written.program, instance); } catch (error) { throw new Error("seed " + seed + " " + name, { cause: error }); }
        });
        inside += performance.now() - time;
        const { api, path } = await run(written.program);
        time = performance.now();
        for (const [position, [name]] of written.requests.entries()) {
            const { value, outcome } = wanted[position], expected = value === null ? outcome : events(value);
            assert.deepEqual(executed(api[name]), expected, "seed " + seed + " " + name + " in " + path);
            outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
            requests += 1;
            steps += wanted[position].steps;
        }
        outside += performance.now() - time;
        for (const [name, count] of written.used) kinds.set(name, (kinds.get(name) ?? 0) + count);
    }
    t.diagnostic(requests + " evaluations with " + steps + " steps");
    t.diagnostic("interpreter " + Math.round(inside) + " ms, Node " + Math.round(outside) + " ms, memory " + Math.round(process.resourceUsage().maxRSS / 1024) + " MiB");
    t.diagnostic([...outcomes].join(" "));
    t.diagnostic([...kinds].join(" "));
});
