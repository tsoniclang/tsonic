import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { deserialize, serialize } from "node:v8";
import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { compile, text as sourceText } from "../support/project.mjs";

const rounds = 15;
// Measured costs and the work behind these exceptions are in design part 8.
const limits = new Map([
    ["cuts", 1.5],
    ["largeCut", 1.5],
    ["countedWords", 1.5],
    ["removals", 1.5],
    ["tree", 1.25],
    ["depth12", 1.5],
]);
const text = "a name of some length",
    longText = "abc{xyz}xy".repeat(100_000);
export const groups = {
    basics: {
        chains: [300_000],
        calls: [34],
        divisions: [30_000_000, 3],
        series: [30_000_000],
        texts: [300_000, text],
    },
    lists: {
        sieve: [3_000_000],
        matrix: [160],
        sorted: [300_000],
        points: [2_000_000],
        words: [200_000, text],
        counted: [1_000_000],
    },
    growth: {
        localText: [10_000_000, "0123456789"],
        fieldText: [10_000_000, "0123456789"],
    },
    operations: {
        methods: [10_000_000, 37],
        captures: [10_000_000, 37],
        joined: [100_000, text],
        cuts: [500_000, text],
        largeCut: [250_000, longText],
        compared: [3_000_000, text],
        spelling: [1_000_000],
        records: [2_000_000],
        countedWords: [300_000, text],
        removals: [200_000],
        choices: [50_000_000],
        optional: [50_000_000],
        caught: [2_000_000],
        owners: [2_000_000, 37],
    },
    waits: {
        items: [10_000_000],
        nested: [1_000_000],
        asyncReady: [100_000],
        asyncWaiting: [100_000],
        bodyWaiting: [100_000],
        delegated: [1_000_000],
        tree: [1_000_000],
        passed: [1_000_000],
        stored: [1_000_000],
        repeated: [1_000_000],
    },
    construction: { fourFields: [10_000_000] },
    depth: { depth2: [60_000], depth12: [12_000] },
};

export async function prepare(group) {
    const root = import.meta.resolve("@tsonic/host/build");
    const local = group === "depth" || group === "construction";
    const input = local
        ? new URL("./" + group + "/input.ts", import.meta.url)
        : new URL("../../../tests/cost/" + group + ".ts", root);
    const source = readFileSync(input, "utf8");
    const names = Object.keys(groups[group]);
    const sources = { "main.ts": source };
    if (group === "waits") {
        sources["clock.ts"] =
            'import { tick as hostTick } from "./timer.js";\n' +
            readFileSync(new URL("clock.ts", input), "utf8").replace("native({", "native({ binds: hostTick,");
        sources["timer.js"] = readFileSync(new URL("./waits/clock.mjs", import.meta.url), "utf8");
    }
    const output = compile(sources, { names, dependencies: { "@tsonic/common": "*" } });
    if (group === "depth") {
        const code = sourceText(output, output.manifest.exports[0].module);
        assert.equal(code.match(/^async function /gm)?.length, 2, code);
        assert.doesNotMatch(code, /observed|startTask|function\*/);
    }
    const { cwd, manifest } = output;
    const { raw = {}, ...hand } = await import("./" + group + "/hand.js");
    const built = {},
        files = {};
    for (const { name, module } of manifest.exports) {
        const file = pathToFileURL(join(cwd, "out", module));
        files[name] = file.href;
        built[name] = (await import(file.href))[name];
    }
    assert.deepEqual(Object.keys(hand).sort(), names.toSorted());
    assert.deepEqual(Object.keys(built).sort(), names.toSorted());
    for (const key of Object.keys(raw)) {
        assert.ok(Object.hasOwn(hand, key), key);
    }
    const clocks =
        group === "waits"
            ? [await import(pathToFileURL(join(cwd, "timer.js"))), await import("./waits/clock.mjs")]
            : [];
    return { built, hand, raw, files, clocks };
}

async function sample(fn, args) {
    globalThis.gc?.();
    const start = performance.now();
    const value = await fn(...args);
    return { value, ms: performance.now() - start };
}

async function collect(group, name, side, file) {
    const module = await import(file);
    const fn = (side === "raw" ? module.raw : module)[name];
    const results = [];
    for (let i = 0; i < rounds; i++) {
        results.push(await sample(fn, groups[group][name]));
    }
    process.stdout.write(serialize(results));
}

function measure(pair, group, name) {
    const hand = new URL("./" + group + "/hand.js", import.meta.url).href;
    const sides = pair.raw[name] ? ["built", "checked", "raw"] : ["built", "checked"];
    const results = sides.map(side => {
        const file = side === "built" ? pair.files[name] : hand;
        const args = ["--expose-gc", import.meta.filename, "sample", group, name, side, file];
        return deserialize(execFileSync(process.execPath, args));
    });
    const answer = results[0][0].value;
    for (const samples of results) {
        assert.equal(samples.length, rounds);
        for (const { value } of samples) {
            assert.equal(value, answer, name);
        }
    }
    const times = results.map(samples => samples.map(sample => sample.ms));
    const [tsonic, checked, raw = checked] = times.map(samples => Math.min(...samples));
    const samples = { tsonic: times[0], checked: times[1], raw: times[2] ?? times[1] };
    return {
        name,
        tsonic,
        checked,
        raw,
        ratio: tsonic / checked,
        rawRatio: tsonic / raw,
        limit: limits.get(name) ?? 1.1,
        samples,
    };
}

async function run(selection) {
    const failures = [];
    console.log(JSON.stringify({ node: process.version, cpu: cpus()[0].model, rounds, statistic: "minimum" }));
    for (const group of selection) {
        assert.ok(Object.hasOwn(groups, group), "Unknown group " + group);
        const pair = await prepare(group);
        for (const name of Object.keys(groups[group])) {
            const row = measure(pair, group, name);
            console.log(JSON.stringify({ group, ...row }));
            if (row.ratio > row.limit) {
                failures.push(name);
            }
        }
    }
    assert.deepEqual(failures, [], "Over the time limit: " + failures.join(", "));
}

if (import.meta.main) {
    const selection = process.argv.slice(2);
    if (selection[0] === "sample") {
        await collect(...selection.slice(1));
    } else {
        await run(selection.length ? selection : Object.keys(groups));
    }
}
