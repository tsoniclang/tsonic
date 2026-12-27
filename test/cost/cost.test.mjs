import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { sourceProject } from "../support/adapter.mjs";
import * as api from "@tsonic/rust";
import { execute } from "../support/build.mjs";

const file = path => fileURLToPath(new URL(path, import.meta.url));
const runtime = file("../../runtime");
const sample = "100_003";
const name = "&name";
const pairs = {
    basics: {
        chains: ["25_000"], calls: ["28"], divisions: [sample, "17"], series: [sample], texts: ["10_000", name],
    },
    growth: { localText: [sample, name], fieldText: [sample, name] },
    lists: {
        sieve: [sample], matrix: ["96"], sorted: ["40_000"], points: [sample], words: ["10_000", name],
        counted: [sample], spread: ["&bytes"], middle: ["&bytes", "37", "61_007"], transfer: ["bytes.clone()"],
        copyWords: ["&words"],
    },
    operations: {
        methods: [sample, "17"], captures: [sample, "17"], joined: ["10_000", name], cuts: [sample, name],
        largeCut: ["2000", "&text"], compared: [sample, name], spelling: [sample], records: [sample],
        countedWords: [sample, name], removals: [sample], choices: [sample], optional: [sample],
        caught: [sample], owners: [sample, "17"], floatText: ["12345.625f64"],
    },
    waits: { items: [sample], early: [sample], nested: [sample], returned: [sample], throwing: [sample], continued: [sample] },
};
const checked = new Set(["divisions", "sieve", "matrix", "sorted", "points", "middle", "cuts", "largeCut", "countedWords", "owners"]);
const repeats = { spread: 512, transfer: 512, middle: 512, copyWords: 32, floatText: 4096 };
const limits = {
    joined: 1.5, // Each list element claims and releases a Text. The Rust client borrows.
    cuts: 3.0, // Part 8. Positions keep their sources and check both against the receiver before the order check.
};

function compile(group, selected) {
    const source = sourceProject(false);
    const input = readFileSync(file(group + "/main.ts"));
    api.addModule(source, "project", "main.ts", input);
    api.addRoot(source, "project", "main.ts");
    const result = api.checkSource(source);
    assert.ok(result.program, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    const names = [];
    api.programEntries(result.program).forEach((entry, index) => {
        names.push(entry.name);
        if (selected.includes(entry.name)) api.selectEntry(options, index);
    });
    assert.deepEqual(names.sort(), Object.keys(pairs[group]).sort());
    const emitted = api.emitRust(result.program, options);
    assert.equal(emitted.diagnostic, null, JSON.stringify(emitted.diagnostic));
    return emitted.project;
}

function line(group, entry) {
    const { name, symbol, fails, waits } = entry;
    const args = pairs[group][name].map(arg => "black_box(" + arg + ")").join(", ");
    const functionName = name.replace(/[A-Z]/g, c => "_" + c.toLowerCase());
    const wrap = (call, check) => (waits ? "measure::ready(" + call + ")" : call) + (check ? ".unwrap()" : "");
    const hand = wrap("hand::" + functionName + "(" + args + ")", checked.has(name));
    const invoked = "generated::" + symbol + "(" + args + ")" + (fails ? ".unwrap()" : "");
    const generated = waits ? "measure::delivered(" + invoked + ")" : invoked;
    return '    measure::pair("' + name + '", ' + (repeats[name] ?? 1) + ", || " + hand + ", || " + generated + ");";
}

function client(group, project, emit = line) {
    const dir = mkdtempSync(join(tmpdir(), "rust-cost-"));
    for (const row of project.files) {
        const path = join(dir, row.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, row.text);
    }
    writeFileSync(join(dir, "Cargo.toml"), `[package]
name = "cost"
version = "0.0.0"
edition = "2024"
publish = false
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
`);
    writeFileSync(join(dir, "main.rs"), `#![allow(dead_code, unused_variables)]
#[path = ${JSON.stringify(file(group + "/hand.rs"))}] mod hand;
#[path = ${JSON.stringify(file("measure.rs"))}] mod measure;
use std::hint::black_box;
use tsonic_runtime::Text;
fn main() {
    tsonic_runtime::start::enter(|| { compare(); Ok(()) }).unwrap();
}
fn compare() {
    let name = Text::literal("alpha-λ");
    let text = Text::from(format!("{}{{abc}}", "prefix".repeat(2048)).as_str());
    let bytes = vec![17u8; 65536];
    let words = vec![Text::from("counted text"); 4096];
${project.manifest.exports.map(entry => emit(group, entry)).join("\n")}
}
`);
    return dir;
}

for (const group of Object.keys(pairs)) {
    test("Rust cost pairs " + group, context => {
        const selected = Object.keys(pairs[group]);
        const project = compile(group, selected);
        const folder = client(group, project);
        const run = execute(folder, "cargo", ["run", "--release", "--offline", "--quiet"]);
        assert.equal(run.status, 0, run.stderr);
        const rows = run.stdout.trim().split("\n").map(row => row.split(" "));
        assert.deepEqual(rows.map(row => row[0]).sort(), selected.sort());
        const defects = [];
        for (const [name, hand, emitted] of rows) {
            const ratio = Number(emitted) / Number(hand);
            context.diagnostic(name + " " + hand + " ns by hand, " + emitted + " ns generated");
            const limit = limits[name] ?? 1.1;
            if (!(Number(hand) > 0 && Number(emitted) > 0 && ratio <= limit)) defects.push(name + " ratio " + ratio);
        }
        assert.deepEqual(defects, []);
    });
}

test("the nested async frame stays within 1.5 times the handwritten frame", context => {
    const project = compile("waits", ["nested"]);
    // The public Result<Task<_>, _> contains a handle. Inspect the future
    // passed to begin before the runtime pins and polls it.
    const root = project.files.find(file => file.path === "lib.rs");
    const maker = root.text.match(/task::begin\((crate::\w+::\w+)\(a0\),/);
    assert.ok(maker, root.text);
    root.text += `\npub fn frame_size(n: i32) -> usize { std::mem::size_of_val(&${maker[1]}(n)) }\n`;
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
