import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { collect, stagePlatform } from "../programs/applications/packages.mjs";
import { emitUniform, frameModule } from "../support/boundary/frame.mjs";
import { sourceProject } from "../support/adapter.mjs";
import * as api from "@tsonic/rust";
import { execute, target } from "../support/build.mjs";

const file = path => fileURLToPath(new URL(path, import.meta.url));
const runtime = file("../../runtime");
const sample = "100_003";
const turnsSample = "100_000";
const name = "&name";
const pairs = {
    basics: {
        chains: ["25_000"],
        calls: ["28"],
        divisions: [sample, "17"],
        series: [sample],
        texts: ["10_000", name],
    },
    growth: { localText: [sample, name], fieldText: [sample, name] },
    lists: {
        sieve: [sample],
        matrix: ["96"],
        sorted: ["40_000"],
        points: [sample],
        words: ["10_000", name],
        counted: [sample],
        spread: ["&bytes"],
        middle: ["&bytes", "37", "61_007"],
        transfer: ["bytes.clone()"],
        copyWords: ["&words"],
    },
    operations: {
        methods: [sample, "17"],
        captures: [sample, "17"],
        joined: ["10_000", name],
        cuts: [sample, name],
        largeCut: ["2000", "&text"],
        compared: [sample, name],
        spelling: [sample],
        records: [sample],
        countedWords: [sample, name],
        removals: [sample],
        choices: [sample],
        optional: [sample],
        caught: [sample],
        owners: [sample, "17"],
        labelledBreak: [sample, "17"],
        floatText: ["12345.625f64"],
    },
    waits: {
        items: [sample],
        early: [sample],
        nested: [sample],
        returned: [sample],
        throwing: [sample],
        continued: [sample],
        asyncReady: [turnsSample],
        asyncWaiting: [turnsSample],
        bodyWaiting: [turnsSample],
        delegated: [turnsSample],
        tree: [turnsSample],
        passed: [turnsSample],
        stored: [turnsSample],
        repeated: [turnsSample],
    },
};
const checked = new Set([
    "divisions",
    "sieve",
    "matrix",
    "sorted",
    "points",
    "middle",
    "cuts",
    "largeCut",
    "countedWords",
    "owners",
    "labelledBreak",
]);
const repeats = { spread: 512, transfer: 512, middle: 512, copyWords: 32, floatText: 4096 };
const limits = {
    passed: 2.5,
    stored: 2.5, // Part 8 §6. The producer is erased across the parameter or field.
    records: 1.5, // Part 8 §6. Conditional addition versus Rust's vectorized filter and sum.
    countedWords: 1.5, // Map insertion receives an owned key even on a hit.
    words: 1.25, // Part 8 §6. The current row retains its claim. Handwritten Rust uses a borrowed string.
    joined: 1.5, // Each list element claims and releases a Text. The Rust client borrows.
    cuts: 3.0, // Part 8. Positions keep their sources and check both against the receiver before the order check.
};

const turns = { asyncReady: 0, asyncWaiting: 98, bodyWaiting: 65 };

const sharedCost = name =>
    readFileSync(new URL("../../../tests/cost/" + name, import.meta.resolve("@tsonic/host/build")), "utf8");

function clock(source) {
    const declaration = sharedCost("clock.ts");
    api.addModule(source, "app", "clock.ts", Buffer.from(declaration));
}

function compile(group, selected) {
    const controls = group === "waits" ? readFileSync(file("waits/main.ts"), "utf8") : "";
    const input = sharedCost(group + ".ts") + "\n" + controls;
    const source = sourceProject(false, input, [], group + ".ts");
    if (group === "waits") {
        clock(source);
    }
    const options = api.createOptions();
    const platform = collect(source, options);
    const result = api.checkSource(source);
    assert.ok(result.assembly, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    const names = [];
    api.programEntries(result.assembly.program).forEach((entry, index) => {
        names.push(entry.name);
        if (selected.includes(entry.name)) {
            api.selectEntry(options, index);
        }
    });
    assert.deepEqual(names.sort(), Object.keys(pairs[group]).sort());
    if (group === "waits" && selected.some(name => turns[name] > 0)) {
        const tick = api
            .externals(result.assembly.program)
            .find(site => site.instance === "app" && site.source === "clock.ts" && site.name === "tick");
        assert.ok(tick);
        api.linkFunction(options, tick.id, "crate::clock::tick");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", "failure", null, "safe");
    }
    // The platform, clock and driver all use one binding per declaration.
    const emitted = emitUniform(result.assembly, options);
    assert.equal(emitted.diagnostic, null, JSON.stringify(emitted.diagnostic));
    if (group === "waits") {
        const root = emitted.project.files.find(file => file.path === "lib.rs");
        if (!emitted.project.frame) {
            root.text += frameModule;
        }
        root.text += `\n#[path = ${JSON.stringify(file("waits/clock.rs"))}] pub mod clock;\n`;
    }
    return { ...emitted.project, platform };
}

// Compare the same generated tree with both the callback and a returned
// iterator. Keep both rows in the time and allocation checks.
function comparisons(names) {
    return names.flatMap(name => (name === "tree" ? [name, "treeIterator"] : [name]));
}

function line(group, entry) {
    const { name, symbol, fails, waits } = entry;
    const values = pairs[group][name].map(arg => "black_box(" + arg + ")");
    const args = values.join(", ");
    // The driver supplies the last input of an executor-dependent entry.
    // Rust checks the type through the generated crate's own re-export.
    if (group === "waits" && entry.types.length === values.length + 1) {
        values.push("&generated::case_driver::Executor");
    }
    assert.equal(values.length, entry.types.length, name + " " + entry.types.join(" "));
    const parameters = values.join(", ");
    const functionName = name.replace(/[A-Z]/g, c => "_" + c.toLowerCase());
    if (turns[name] !== undefined) {
        const expected = turns[name];
        const drive = call => `|| {
            let sum = generated::case_driver::finish(async { Ok(${call}) }).unwrap();
            assert_eq!(generated::clock::take_turns(), ${expected});
            assert_eq!(sum, 3333266667i64);
            sum
        }`;
        const hand = drive(`hand::${functionName}(${args}).await`);
        const actual = drive(`match generated::${symbol}(${parameters})?.wait().await {
            tsonic_runtime::task::Delivery::Delivered(sum) => sum,
            _ => panic!("unexpected termination of generator client"),
        }`);
        return `    measure::pair("${name}", 1, ${hand}, ${actual});`;
    }
    const hand = waits
        ? "measure::delivered(hand::start_" + functionName + "(" + args + "))"
        : "hand::" + functionName + "(" + args + ")" + (checked.has(name) ? ".unwrap()" : "");
    const invoked = "generated::" + symbol + "(" + parameters + ")" + (fails ? ".unwrap()" : "");
    const generated = waits ? "measure::delivered(" + invoked + ")" : invoked;
    return comparisons([name])
        .map(label => {
            const reference = label === name ? hand : "hand::tree_iterator(" + args + ")";
            return `    measure::pair("${label}", ${repeats[name] ?? 1}, || ${reference}, || ${generated});`;
        })
        .join("\n");
}

function client(group, project, emit = line) {
    const dir = temporaryDirectory("rust-cost-");
    for (const row of project.files) {
        const path = join(dir, row.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, row.text);
    }
    writeFileSync(
        join(dir, "Cargo.toml"),
        `[package]
name = "cost"
version = "0.0.0"
edition = "2024"
publish = false
[features]
allocations = []
[lib]
name = "generated"
path = "lib.rs"
[[bin]]
name = "cost"
path = "main.rs"
[dependencies]
tsonic_runtime = { path = ${JSON.stringify(runtime)} }
[profile.release]
opt-level = 3
lto = "off"
`,
    );
    writeFileSync(
        join(dir, "main.rs"),
        `#![allow(dead_code, unused_variables)]
#[path = ${JSON.stringify(file(group + "/hand.rs"))}] mod hand;
#[path = ${JSON.stringify(file("measure.rs"))}] mod measure;
#[cfg(feature = "allocations")]
#[path = ${JSON.stringify(file("../support/heap.rs"))}] mod heap;
use std::hint::black_box;
use tsonic_runtime::Text;
fn main() {
    compare();
${project.manifest.exports
    .filter(e => turns[e.name] !== undefined)
    .map(e => emit(group, e))
    .join("\n")}
}
fn compare() {
    let name = Text::literal("alpha-λ");
    let text = Text::from(format!("{}{{abc}}", "prefix".repeat(2048)).as_str());
    let bytes = vec![17u8; 65536];
    let words = vec![Text::from("counted text"); 4096];
${project.manifest.exports
    .filter(e => turns[e.name] === undefined)
    .map(entry => emit(group, entry))
    .join("\n")}
}
`,
    );
    if (project.platform) {
        stagePlatform(dir, runtime);
    }
    return dir;
}

for (const group of Object.keys(pairs)) {
    test("Rust allocation pairs " + group, context => {
        const selected = Object.keys(pairs[group]);
        const folder = client(group, compile(group, selected));
        const run = execute(folder, "cargo", ["run", "--release", "--offline", "--quiet", "--features", "allocations"]);
        assert.equal(run.status, 0, run.stderr);
        assert.equal(run.stderr, "");
        const rows = run.stdout
            .trim()
            .split("\n")
            .map(row => row.split(" "));
        assert.deepEqual(rows.map(row => row[0]).sort(), comparisons(selected).sort());
        const defects = [];
        for (const [name, hand, emitted] of rows) {
            const extra = Number(emitted) - Number(hand);
            const allowed = ["passed", "stored", "throwing", "middle"].includes(name) ? 1 : 0;
            context.diagnostic(name + " allocations " + hand + " by hand, " + emitted + " generated");
            if (!Number.isSafeInteger(extra) || (turns[name] === undefined && extra > allowed)) {
                defects.push(name + " extra allocations " + extra);
            }
        }
        assert.deepEqual(defects, []);
    });

    test("Rust cost pairs " + group, context => {
        const selected = Object.keys(pairs[group]);
        const project = compile(group, selected);
        const folder = client(group, project);
        const built = execute(folder, "cargo", ["build", "--release", "--offline", "--quiet"]);
        assert.equal(built.status, 0, built.stderr);
        const binary = join(target(folder), "release", "cost");
        const samples = new Map(comparisons(selected).map(name => [name, []]));
        for (let index = 0; index < 5; index++) {
            const run = execute(folder, binary, []);
            assert.equal(run.status, 0, run.stderr);
            assert.equal(run.stderr, "");
            const rows = run.stdout
                .trim()
                .split("\n")
                .map(row => row.split(" "));
            assert.deepEqual(rows.map(row => row[0]).sort(), comparisons(selected).sort());
            for (const [name, hand, emitted] of rows) {
                const ratio = Number(emitted) / Number(hand);
                assert.ok(Number(hand) > 0 && Number(emitted) > 0 && Number.isFinite(ratio), name);
                samples.get(name).push({ hand, emitted, ratio });
            }
        }
        const defects = [];
        for (const [name, observations] of samples) {
            const ratios = observations.map(row => row.ratio);
            const { hand, emitted, ratio } = observations.sort((a, b) => a.ratio - b.ratio)[2];
            const pending = turns[name];
            const timing =
                name +
                " " +
                hand +
                " ns by hand, " +
                emitted +
                " ns generated, median " +
                ratio +
                ", ratios " +
                ratios.join(", ");
            context.diagnostic(pending === undefined ? timing : timing + ", pending " + pending);
            const limit = limits[name] ?? 1.1;
            if (pending === undefined && ratio > limit) {
                defects.push(name + " ratio " + ratio);
            }
        }
        assert.deepEqual(defects, []);
    });
}

test("the nested async frame stays within 1.5 times the handwritten frame", context => {
    const project = compile("waits", ["nested"]);
    // The public Result<Task<_>, _> contains a handle. Inspect the future
    // passed to started before the runtime pins and polls it.
    const root = project.files.find(file => file.path === "lib.rs");
    const maker = root.text.match(/task::started\((crate::\w+::\w+)\(a0, a1\.clone\(\)\),/);
    assert.ok(maker, root.text);
    root.text += `\npub fn frame_size(n: i32) -> usize { std::mem::size_of_val(&${maker[1]}(n, case_driver::Executor)) }\n`;
    const folder = client("waits", project, (_, entry) => {
        assert.equal(entry.name, "nested");
        assert.equal(entry.waits, true);
        return `    let hand = hand::nested(black_box(7));
    println!("{} {}", std::mem::size_of_val(&hand), generated::frame_size(black_box(7)));`;
    });
    const run = execute(folder, "cargo", ["run", "--release", "--offline", "--quiet"]);
    assert.equal(run.status, 0, run.stderr);
    const [hand, emitted] = run.stdout.trim().split(" ").map(Number);
    context.diagnostic(`nested frame in bytes, hand ${hand}, generated ${emitted}`);
    assert.ok(hand > 0 && emitted > 0 && 2 * emitted <= 3 * hand);
});
