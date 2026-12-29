import assert from "node:assert/strict";
import { test } from "node:test";
import { run as compileSource } from "../../support/source.mjs";
import { exercise, installed, text } from "../../support/project.mjs";
import { contract } from "../../support/run-text.mjs";

async function compiled({ source }, guard, signature) {
    const { project, api, text } = await compileSource(source.join("\n"));
    if (signature !== undefined) {
        const { parameters, result } = project.exports[0];
        assert.deepEqual([parameters, result], signature);
    }
    if (guard !== undefined) {
        assert.equal(text.includes("guardInputs"), guard);
    }
    return api.run;
}

for (const name of ["sequence-direct", "sequence-inside"]) {
    test(name + " loses the pending owner on failed iterator close", () => {
        const result = installed(contract("failure/results/suspended-results/" + name), ["run"]);
        // Written finalizer, displaced result, then the replacement result.
        exercise(result, "assert.equal(api.run(), 213);");
    });
}

test("request rejection and close after break release the current item before the first owner", () => {
    const result = installed(contract("failure/releases/async-advance/request-after-transfer-and-close"), ["run"]);
    exercise(
        result,
        `
        assert.equal(await api.run(0), 219);
        for (const mode of [1, 2, 3]) {
            assert.equal(await api.run(mode), 2319);
        }
    `,
    );
});

test("dropping an unopened async generator ends its inputs in reverse order without entering it", () => {
    const result = installed(
        `
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        class Token {
            log: Arc<Atomic<int32>>;
            id: int32;
            constructor(log: Arc<Atomic<int32>>, id: int32) { this.log = log.clone(); this.id = id; }
            @drop end(this: mut<Token>): void { this.log.value.store(this.log.value.load() * 10 + this.id); }
        }
        async function* rows(a: owned<Token>, b: owned<Token>): AsyncSequence<int32> {
            a.log.value.store(9);
            yield a.id + b.id;
        }
        export function run(): int32 {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            { const unopened = rows(new Token(log, 1), new Token(log, 2)); }
            return log.value.load();
        }
    `,
        ["run"],
    );
    assert.match(text(result, result.manifest.exports[0].module), /guardInputs/);
    exercise(result, "assert.equal(api.run(), 21);");
});

test("an async generator with no visible input end uses the native iterator", async () => {
    const run = await compiled(
        {
            source: [
                "async function* rows(n: owned<int32>): AsyncSequence<int32> { yield n; }",
                "export async function run(): Task<int32> { for await (const n of rows(42)) return n; return 0; }",
            ],
        },
        false,
    );
    assert.equal(await run(), 42);
});

test("a field loan always returns its object and key to an outside caller", async () => {
    const run = await compiled(
        {
            source: [
                "class Pair { left: int32; right: int32; constructor() { this.left = 1; this.right = 2; } }",
                "function left(p: mut<Pair>): mut<int32> { return p.left; }",
                "export function run(p: mut<Pair>): mut<int32> { return left(p); }",
            ],
        },
        undefined,
        [["Location"], "Location"],
    );
    const pair = { left: 41, right: 7 },
        keys = [];
    const base = run({ current: pair }, "current", keys);
    assert.equal(base, pair);
    assert.deepEqual(keys, ["left"]);
    base[keys[0]] += 1;
    assert.deepEqual(pair, { left: 42, right: 7 });
});

test("a change input keeps both words even when the function only changes a field", async () => {
    const run = await compiled(
        {
            source: [
                "class Counter { n: int32; constructor() { this.n = 1; } }",
                "export function run(c: mut<Counter>, amount: int32): void { c.n += amount; }",
            ],
        },
        undefined,
        [["Location", "Direct"], "Direct"],
    );
    const row = [{ n: 3 }, { n: 40 }];
    run(row, 1, 2);
    assert.deepEqual(row, [{ n: 3 }, { n: 42 }]);
});

test("failure at Replace installs the new field before cleanup crosses its scope", async () => {
    const change = await compiled({
        source: [
            "class Box {",
            "    item: Sequence<int32>;",
            "    constructor(it: owned<Sequence<int32>>) { this.item = move(it); }",
            "}",
            "export function run(old: owned<Sequence<int32>>, fresh: owned<Sequence<int32>>): void {",
            "    let box = new Box(move(old));",
            "    box.item = move(fresh);",
            "}",
        ],
    });
    for (const broken of [false, true]) {
        const events = [];
        const item = (name, fail) => ({
            return() {
                events.push(name);
                if (fail) {
                    throw new Error(name);
                }
            },
        });
        assert.throws(() => change(item("old", true), item("fresh", broken)), { message: broken ? "fresh" : "old" });
        assert.deepEqual(events, ["old", "fresh"]);
    }
});

test("failure after clear ends the detached interval and the owner acquired just before it", async () => {
    const change = await compiled({
        source: [
            "export function run(items: owned<Sequence<int32>[]>, next: () => Sequence<int32>): void {",
            "    const kept = next();",
            "    items.clear();",
            "}",
        ],
    });
    const events = [];
    const item = n => ({
        return() {
            events.push(n);
            if (n !== 3) {
                throw new Error("end " + n);
            }
        },
    });
    const values = [item(1), item(2)];
    assert.throws(() => change(values, () => item(3)), /end 1/);
    assert.deepEqual(events, [2, 1, 3]);
    assert.deepEqual(values, []);
});
