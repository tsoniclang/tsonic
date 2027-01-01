import { frameModule } from "./boundary/frame.mjs";
import { temporaryDirectory } from "./temporary.mjs";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCalls, execute, runtime } from "./build.mjs";
import { miri } from "./miri.mjs";
import { invocation, resultAnswers } from "./emission.mjs";

const heap = fileURLToPath(new URL("./heap.rs", import.meta.url));

// Each case is its own crate. The batch links all clients to one runtime.
// Prefix the response for each call so a void result has an explicit record.
const support = String.raw`
trait Answer {
    fn json(&self) -> String;
    fn row(&self) -> String { format!("{{\"gives\":{}}}", self.json()) }
}
impl Answer for core::convert::Infallible {
    fn json(&self) -> String { match *self {} }
}
impl Answer for () {
    fn json(&self) -> String { String::from("null") }
    fn row(&self) -> String { String::from("{}") }
}
macro_rules! scalar {
    ($($t:ty),*) => { $(impl Answer for $t { fn json(&self) -> String { self.to_string() } })* };
}
scalar!(bool, i8, u8, i16, u16, i32, u32);
macro_rules! wide {
    ($t:ty) => { impl Answer for $t {
        fn json(&self) -> String { format!("{{\"integer\":\"{}\"}}", self) }
    } };
}
wide!(i64);
wide!(u64);
impl Answer for f64 {
    fn json(&self) -> String {
        let special = if self.is_nan() { "NaN" } else if *self == f64::INFINITY { "Infinity" }
            else if *self == f64::NEG_INFINITY { "-Infinity" }
            else if self.to_bits() == (-0.0f64).to_bits() { "-0" } else { return self.to_string() };
        format!("{{\"float\":\"{}\"}}", special)
    }
}
impl Answer for f32 { fn json(&self) -> String { (*self as f64).json() } }
impl Answer for tsonic_runtime::F16 { fn json(&self) -> String { self.to_f64().json() } }
impl Answer for tsonic_runtime::BF16 { fn json(&self) -> String { self.to_f64().json() } }
impl Answer for tsonic_runtime::Text {
    fn json(&self) -> String {
        let mut result = String::from("\"");
        for unit in self.as_str().encode_utf16() { result.push_str(&format!("\\u{:04x}", unit)); }
        result.push('"');
        result
    }
}
impl<T: Answer> Answer for tsonic_runtime::Owned<T> {
    fn json(&self) -> String { self.get().json() }
}
impl<T: Answer + tsonic_runtime::TryReleaseWith<E>, E> Answer for tsonic_runtime::OwnedWith<T, E> {
    fn json(&self) -> String { self.get().json() }
}
impl<T: Answer> Answer for Option<T> {
    fn json(&self) -> String { self.as_ref().map_or_else(|| String::from("null"), Answer::json) }
}
impl<T> Answer for tsonic_runtime::Empty<T> {
    fn json(&self) -> String { String::from("[]") }
}
impl<T: Answer, const N: usize> Answer for [T; N] {
    fn json(&self) -> String { format!("[{}]", self.iter().map(Answer::json).collect::<Vec<_>>().join(",")) }
}
impl<T: Answer> Answer for Vec<T> {
    fn json(&self) -> String { format!("[{}]", self.iter().map(Answer::json).collect::<Vec<_>>().join(",")) }
}
fn answer(value: impl Answer) { println!("{}", value.row()); }
fn failed(error: tsonic_runtime::Failure) { println!("{{\"throws\":{}}}", error.message().json()); }
`;

function client(folder, row) {
    for (const file of row.output.files) {
        const path = resolve(folder, file.path);
        assert.ok(path.startsWith(folder + sep) && path.endsWith(".rs"));
        mkdirSync(dirname(path), { recursive: true });
        let text = file.text;
        if (file.path === "lib.rs" && row.output.support) {
            // The native test library publishes the same API to every case. Each imports its own subset.
            text += "\npub mod boundary {\n" + row.output.support + "\n}\n";
        }
        if (file.path === "lib.rs" && row.calls.length) {
            if (!row.output.frame && row.output.manifest.exports.some(entry => entry.waits || entry.task)) {
                text += frameModule;
            }
            const warm = row.output.files
                .flatMap(file => file.statics)
                .map(name => `    std::sync::LazyLock::force(&crate::${name});`);
            if (row.output.support) {
                warm.push("    crate::boundary::prepare();");
            }
            const finish = row.output.support ? "\n        crate::boundary::finish();" : "";
            const calls = row.calls.map(
                call => "    measure(|| {\n" + invocation(row.output, call) + finish + "\n    });",
            );
            text +=
                "\npub mod ts0_client {\n" +
                support +
                resultAnswers(row.output) +
                "\npub fn client(measure: fn(fn())) {\n" +
                [...warm, ...calls].join("\n") +
                "\n}\n}\n";
        }
        writeFileSync(path, text);
    }
}

function batch(rows, release) {
    const folder = temporaryDirectory("tsonic-rust-calls-");
    const checkOnly = rows.every(row => !row.calls.length);
    const dependencies = [];
    const lines = [];
    for (const [index, row] of rows.entries()) {
        const name = "case_" + index;
        const path = join(folder, name);
        client(path, row);
        const manifest = `[package]\nname = "${name}"\nversion = "0.0.0"\nedition = "2024"\n[lib]\npath = "lib.rs"\n`;
        writeFileSync(
            join(path, "Cargo.toml"),
            manifest + `[dependencies]\ntsonic_runtime = { path = ${JSON.stringify(runtime)} }\n`,
        );
        dependencies.push(`${name} = { path = "${name}" }`);
        if (row.calls.length) {
            lines.push(`if first <= ${index} { println!("#${index}"); ${name}::ts0_client::client(heap::measure); }`);
        }
    }
    const sources = new Map(rows.map(({ output }, index) => [index, output.files]));
    if (checkOnly) {
        const members = rows.map((_, index) => "case_" + index);
        writeFileSync(
            join(folder, "Cargo.toml"),
            `[workspace]\nresolver = "3"\nmembers = ${JSON.stringify(members)}\n`,
        );
        const { rejected, warnings } = buildCalls(folder, release, true, sources);
        return rejected ? { rejected, warnings } : { answers: rows.map(() => []), warnings };
    }
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[workspace]
members = ["case_*"]

[package]
name = "calls"
version = "0.0.0"
edition = "2024"
[[bin]]
name = "calls"
path = "main.rs"
[dependencies]
${dependencies.join("\n")}
`,
    );
    writeFileSync(
        join(folder, "main.rs"),
        `#[path = ${JSON.stringify(heap)}] mod heap;
fn main() {
    drop(std::io::stdout().lock());
    let _owner = std::thread::current();
    let first = std::env::args().nth(1).map_or(0, |word| word.parse::<usize>().unwrap());
    ${lines.join("\n    ")}
}
`,
    );
    const built = buildCalls(folder, release, false, sources);
    if (built.rejected) {
        return built;
    }
    const model = process.env.TSONIC_RUST_CASE_MIRI;
    if (model) {
        assert.ok(["stacked", "tree"].includes(model), model);
    }
    const start = first =>
        model ? miri(folder, model === "tree", execute, [first]) : execute(folder, built.executable, [String(first)]);
    return { ...runRows(rows, start), warnings: built.warnings };
}

// A program that stops with a panic ends the process. Each case first prints a line with
// its number, so the last one names the case that stopped. The same executable goes on
// with the case after it.
export function runRows(rows, start) {
    const answers = [];
    const stopped = new Map();
    while (answers.length < rows.length) {
        const first = answers.length;
        const run = start(first);
        const found = new Map();
        let last = first;
        for (const line of run.stdout.split("\n").filter(line => line !== "")) {
            if (line.startsWith("#")) {
                last = Number(line.slice(1));
                found.set(last, []);
            } else {
                found.get(last).push(JSON.parse(line));
            }
        }
        const failed = run.status !== 0;
        const end = failed ? last : rows.length;
        for (let index = first; index < end; index += 1) {
            const results = found.get(index) ?? [];
            assert.equal(results.length, rows[index].calls.length, rows[index].name);
            answers.push(results);
        }
        if (!failed) {
            assert.equal(run.stderr, "");
            break;
        }
        stopped.set(last, run.stderr.trim());
        answers.push(null);
    }
    return { answers, stopped };
}

// Re-number a smaller group after each rejection. Keep row names and
// original indices so a second failure cannot displace an earlier one.
// A caller that passes `failures` gets them there, with the results of all other rows.
export function groups(rows, compile, failures = null) {
    const results = new Array(rows.length);
    const found = failures ?? [];
    const authored = { dead_code: new Set(), unused_variables: new Set(), unused_assignments: new Set() };
    for (let start = 0; start < rows.length; start += 32) {
        let pending = rows.slice(start, start + 32).map((row, i) => ({ row, index: start + i }));
        while (pending.length) {
            const { answers, rejected, warnings, stopped = new Map() } = compile(pending.map(item => item.row));
            for (const [i, diagnostics] of warnings ?? []) {
                for (const warning of diagnostics) {
                    authored[warning.code].add(JSON.stringify([pending[i].index, warning]));
                }
            }
            if (!rejected) {
                assert.equal(answers.length, pending.length);
                pending.forEach(({ row, index }, i) => {
                    results[index] = answers[i];
                    if (stopped.has(i)) {
                        found.push(row.name + " " + stopped.get(i));
                    }
                });
                break;
            }
            assert.ok(rejected.size > 0);
            for (const [i, diagnostic] of rejected) {
                assert.ok(pending[i], "invalid Cargo case index " + i);
                found.push(pending[i].row.name + " " + diagnostic);
            }
            pending = pending.filter((_, i) => !rejected.has(i));
        }
    }
    if (authored.dead_code.size || authored.unused_variables.size || authored.unused_assignments.size) {
        console.info(
            "Rust source warnings",
            "unused_variables",
            authored.unused_variables.size,
            "unused_assignments",
            authored.unused_assignments.size,
            "dead_code",
            authored.dead_code.size,
        );
    }
    if (failures === null) {
        assert.equal(found.length, 0, found.join("\n"));
    }
    return results;
}

export function runAll(rows, release = process.env.TSONIC_RUST_CASE_RELEASE === "1", failures = null) {
    return groups(rows, batchRows => batch(batchRows, release), failures);
}
