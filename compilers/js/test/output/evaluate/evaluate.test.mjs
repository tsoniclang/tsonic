import assert from "node:assert/strict";
import { test } from "node:test";
import { write } from "./bodies.mjs";
import { compareWith, compiler, execute } from "./evaluation.mjs";

const start = Number(process.env.EVALUATE_SEED ?? 1),
    programs = Number(process.env.EVALUATE_PROGRAMS ?? 60);

test("random bodies give the same events, values and faults in the compiler and in Node", async t => {
    const kinds = new Map(),
        outcomes = new Map(),
        last = start + programs - 1;
    let requests = 0,
        steps = 0,
        inside = 0,
        outside = 0;
    t.diagnostic("seeds " + start + " to " + last);
    const client = await compiler();
    for (let seed = start; seed <= last; seed++) {
        const source = write(seed, kinds);
        const { path, expected, time } = await compareWith(client, source).catch(error => {
            throw Error("seed " + seed + ": " + error.message, { cause: error });
        });
        inside += time;
        assert.equal(expected.length, 6 * 16 * 2);
        const began = performance.now();
        const values = await execute(
            path,
            expected.map(item => item.name),
        );
        for (const [index, item] of expected.entries()) {
            const { name, value } = item;
            assert.deepEqual(values[index], value, "seed " + seed + " " + name + " in " + path);
            const outcome = typeof value === "string" ? value : value[0] ? "caught" : "produced";
            outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
            requests++;
            steps += item.steps;
        }
        outside += performance.now() - began;
    }
    t.diagnostic(requests + " evaluations with " + steps + " steps");
    t.diagnostic(
        "interpreter " +
            Math.round(inside) +
            " ms, Node " +
            Math.round(outside) +
            " ms, memory " +
            Math.round(process.resourceUsage().maxRSS / 1024) +
            " MiB",
    );
    t.diagnostic([...outcomes].join(" "));
    t.diagnostic([...kinds].join(" "));
    if (programs >= 60) {
        for (const kind of ["produced", "caught", "escaped: ConversionRange", "escaped: Throw"]) {
            assert.ok(outcomes.get(kind) > 0, kind);
        }
        assert.equal(
            outcomes.get("caught"),
            [...outcomes].filter(([kind]) => kind.startsWith("escaped:")).reduce((n, [, count]) => n + count, 0),
        );
    }
});
