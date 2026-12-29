import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build, compileChecker, describe, generate, repair, types } from "../verify/bodies.mjs";
import { load } from "./build.mjs";
import { Model, Tape, TooLong } from "./owners.mjs";

const seeds = { first: Number(process.env.EVALUATE_SEED ?? 1), count: Number(process.env.EVALUATE_BODIES ?? 600) };
let client, known;
before(async () => {
    await load();
    client = await compileChecker();
    known = describe(client);
});

// The findings of a body, as `repair` reads them: a slot is its number behind `s`, and field 1 of type 4 is `t4.1`.
function findings(body) {
    const summaries = client.createSummaries(2, known),
        text = " ".repeat(20000);
    for (const fails of [false, true]) {
        client.declare(summaries, true);
        const operations = [{ kind: "set", to: 0 }, ...(fails ? [{ kind: "throw", error: 0 }] : [])];
        client.giveBody(
            summaries,
            fails ? 1 : 0,
            build(client, known, { slots: [{ kind: "temporary" }], operations }),
            known,
        );
    }
    const answer = client.check(
        build(client, known, body),
        client.solveAll(summaries),
        client.answersFor(text, known, ""),
        0xffff_ffff,
    );
    const label = at =>
        at < 10000
            ? String(at)
            : at < 15000
              ? "s" + (at - 10000)
              : "t" + Math.floor((at - 15000) / 20) + "." + ((at - 15000) % 20);
    return Array.from({ length: client.findings(answer) }, (_, i) =>
        [client.codeAt(answer, i), label(client.foundAt(answer, i)), label(client.declaredAt(answer, i))].join(" "),
    );
}

function drawsOf(seed) {
    let state = seed;
    return Array.from({ length: 60 }, () => {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0;
        const value = (state >>> 16) & 15;
        return value < 5 ? 0 : value < 13 ? 1 : value === 13 ? 2 ** 31 - 1 : value;
    });
}

// Runs a body several times with other draws, and gives the events of the reference. A run that is too long is left out.
function compare(body, starts, seen, name) {
    const all = starts.flatMap(drawsOf),
        model = new Model(),
        runs = [];
    starts.forEach((_, run) => {
        const before = [model.events.length, model.made.length];
        try {
            model.start(body, all.slice(run * 60, (run + 1) * 60));
            runs.push(run * 60);
        } catch (error) {
            if (!(error instanceof TooLong)) {
                throw error;
            }
            [model.events.length, model.made.length] = before;
            seen.long += 1;
        }
    });
    const tape = new Tape(all),
        run = tape.body(body),
        events = tape.events(runs.map(start => [run, start]));
    assert.deepEqual(events, model.events, name);
    // Without the order: each object that has a hook is released once. One that was never complete has no hook to run.
    const owned = model.made
        .filter(({ type, partial }) => types[type].duty === "release" && partial !== true)
        .map(({ number }) => number);
    assert.deepEqual(
        events.filter(event => event > 0 && event < 1_000_000).sort((a, b) => a - b),
        owned,
        name,
    );
    seen.runs += runs.length;
    seen.owners += owned.length;
    seen.partial += model.made.filter(({ partial }) => partial === true).length;
    seen.failures += events.filter(event => event === -1).length;
    return events;
}

test("an owned input that one branch moves away is released by flag at the end", () => {
    const { slots, operations } = {
        slots: [
            { kind: "input", type: 1 },
            { kind: "input", type: 0 },
            { kind: "temporary", type: 1 },
        ],
        operations: [
            {
                kind: "choose",
                test: 1,
                yes: [
                    { kind: "move", to: 2, from: 0 },
                    { kind: "call", instance: 0, inputs: [2] },
                ],
                no: [],
            },
            { kind: "call", instance: 0 },
        ],
    };
    const body = { slots, operations };
    assert.deepEqual(findings(body), []);
    for (const value of [0, 1]) {
        const model = new Model(),
            tape = new Tape([value]);
        model.start(body, [value]);
        assert.deepEqual(model.events, [1_000_001, 1]);
        assert.deepEqual(tape.events([[tape.body(body), 0]]), model.events);
    }
});

test("replacing a field on a later lap keeps the order of first arrival", () => {
    const fill = at => [
        { kind: "call", instance: 0, to: 2 },
        { kind: "write", to: [0, at], value: 2 },
    ];
    const body = {
        building: true,
        loops: 1,
        slots: [
            { kind: "result", type: 4 },
            { kind: "temporary", type: 0 },
            { kind: "temporary", type: 1 },
        ],
        operations: [
            { kind: "begin", to: 0 },
            {
                kind: "loop",
                mark: 0,
                step: [],
                body: [
                    { kind: "call", instance: 0, to: 1 },
                    { kind: "choose", test: 1, yes: fill(0), no: fill(1) },
                    { kind: "call", instance: 1 },
                ],
            },
        ],
    };
    assert.deepEqual(findings(body), []);
    // Fill a, b, a (or b, a, b), then fail. The third field is still absent.
    for (const first of [0, 1]) {
        const draws = [first, 1, 1 - first, 1, first, 0];
        const tape = new Tape(draws),
            model = new Model();
        model.start(body, draws);
        assert.deepEqual(model.events, [1_000_001, 1_000_002, 1_000_003, 1_000_004, 2, 3, 4, -1]);
        assert.deepEqual(tape.events([[tape.body(body), 0]]), model.events);
    }
});

function several(guarded) {
    const seen = { bodies: 0, refused: 0, runs: 0, long: 0, owners: 0, partial: 0, failures: 0 };
    for (let seed = seeds.first; seed < seeds.first + seeds.count; seed += 1) {
        const body = generate(seed, true, guarded, false, false);
        let finds = findings(body);
        while (finds.length !== 0 && repair(body, finds)) {
            finds = findings(body);
        }
        if (finds.length !== 0) {
            seen.refused += 1;
            continue;
        }
        compare(
            body,
            [1, 2, 3, 4].map(run => seed * 16 + run),
            seen,
            "seed " + seed,
        );
        seen.bodies += 1;
    }
    console.log("seeds " + seeds.first + " to " + (seeds.first + seeds.count - 1) + ": " + JSON.stringify(seen));
    assert.ok(
        seen.bodies > seeds.count / 2 && seen.owners > seeds.count && seen.failures > seeds.count / 10,
        JSON.stringify(seen),
    );
}

test("random bodies release each owner once and in the order of the reference", { timeout: 600_000 }, () =>
    several(false),
);

test("random bodies with protected regions do the same", { timeout: 600_000 }, () => several(true));
