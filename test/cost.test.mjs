import assert from "node:assert/strict";
import { cpSync, readdirSync } from "node:fs";
import { join as pathOf } from "node:path";
import test from "node:test";
import { buildMojo, join, limited, scratch } from "./support/build.mjs";
import { compileFolder, write } from "./support/program.mjs";
import { emittedCases, projectsOf } from "./support/emission.mjs";

const rounds = 15;

function pair(group) {
    const source = new URL("../test/cost/" + group + ".ts", import.meta.resolve("@tsonic/host/build"));
    const folder = scratch("pair"), controls = pathOf("test/cost", group);
    cpSync(source, pathOf(folder, "main.ts"));
    for (const name of readdirSync(controls)) {
        if (name.endsWith(".mojo")) cpSync(pathOf(controls, name), pathOf(folder, name));
    }
    return compileFolder(folder, { library: true });
}

// The functions of a folder with their inputs, and the largest ratio of our time to that of Mojo written by hand. The last word is for one that gets the loop, and for one that gives a task. `text`
// is an input that both programs have as a text.
const groups = {
    basics: [
        ["chains", ["300000"], 1.1], ["calls", ["34"], 1.1], ["divisions", ["30000000", "3"], 1.1],
        ["series", ["30000000"], 1.1], ["texts", ["300000", "text"], 1.1],
    ],
    lists: [
        ["sieve", ["3000000 UInt32"], 1.1], ["matrix", ["160 UInt32"], 1.1], ["sorted", ["300000 UInt32"], 1.2], ["points", ["2000000"], 1.1], ["words", ["200000", "text"], 1.1],
        ["counted", ["1000000"], 1.1],
    ],
    growth: [["localText", ["10000000", "ten"], 1.2], ["fieldText", ["10000000", "ten"], 1.2]],
    operations: [
        ["methods", ["10000000", "37"], 1.1], ["captures", ["10000000", "37"], 1.1],
        ["joined", ["100000", "text"], 1.1],
        // The short cut checks the source of two positions for each slice. Its offset control retains neither.
        ["cuts", ["500000 UInt32", "text"], 1.5],
        // The limit uses checked positions. Report the raw offsets separately to expose the two retains and releases.
        ["largeCut", ["250000", "longText"], 1.1], ["compared", ["3000000 UInt32", "text"], 1.1], ["spelling", ["1000000"], 1.1],
        ["records", ["2000000"], 1.1], ["countedWords", ["300000 UInt32", "text"], 1.1],
        // OrderedMap maintains the gaps in its insertion order as well as the hash table.
        ["removals", ["200000"], 1.5], ["choices", ["50000000"], 1.1], ["optional", ["50000000"], 1.1],
        ["caught", ["2000000"], 1.1], ["owners", ["2000000", "37"], 1.1],
        ["labelledBreak", ["2000000", "37"], 1.1],
    ],
    // The five nested tasks run scheduler, cancellation and failure paths in addition to the hand frames.
    waits: [["items", ["10000000"], 1.1, "loop"], ["nested", ["1000000"], 1.5, "task"]],
};

// An input as Mojo cannot know it while it builds. A name behind the number is its type.
function given(input) {
    const [value, type = "Int32"] = input.split(" ");
    if (value === "longText") return "longText";
    if (value === "ten") return 'String("0123456789")';
    return value === "text" ? "text" : `${type}(external_call["tsonic_unknown", Int](${value}))`;
}

function measurement(functions) {
    const names = functions.map(([name]) => name), loops = functions.some(([, , , waits]) => waits);
    const part = (name, inputs, whose, callee, waits) => `
    best = UInt.max
    for _ in range(${rounds}):
        var before = external_call["tsonic_blocks_made", Int]()
        var start = perf_counter_ns()
        var result = ${waits === "task" ? "finish(" : ""}${callee}(${waits ? "loop, " : ""}${inputs.map(given).join(", ")})${waits === "task" ? ', loop, "measure")' : ""}
        best = min(best, UInt(perf_counter_ns() - start))
        shown = String(external_call["tsonic_blocks_made", Int]() - before, " ", result)
    print("${name} ${whose}", best, shown)
`;
    const samples = functions.map(([name, inputs, , waits]) => part(name, inputs, "ours", name, waits)
        + part(name, inputs, "hand", "hand_" + name)
        + (name === "largeCut" ? part(name, inputs, "raw", "offsets") : "")).join("");
    const timed = loops ? "    var loop = newloop()\n    try:" + samples.replaceAll("\n    ", "\n        ") + "    finally:\n        loop^.end()\n" : samples;
    return `from std.ffi import external_call
from std.time import perf_counter_ns
from tsonic_runtime.fault import Failure
${loops ? "from tsonic_frames import newloop\nfrom tsonic_runtime.frame import finish\n" : ""}from hand import ${names.map(name => name + " as hand_" + name).join(", ")}${names.includes("largeCut") ? ", offsets" : ""}
from tsonic_program.app.main import ${names.join(", ")}


def run() raises Failure:
    var text = String("a name of some length")
    ${names.includes("largeCut") ? 'var longText = String("abc{xyz}xy") * 100000' : ""}
    var best: UInt
    var shown = String("")
${timed}

def main() raises:
    try:
        run()
    except failure:
        raise Error(failure.text)
`;
}

for (const [group, functions] of Object.entries(groups)) test("the cost of " + group + " against Mojo written by hand", context => {
    const output = pair(group), blocks = pathOf(scratch("blocks"), "blocks.o");
    assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
    if (group === "growth") {
        const source = output.files.find(file => file.path.endsWith("/main.mojo")).text;
        assert.match(source, /output \+= piece/);
        assert.match(source, /this\.output \+= piece/);
        assert.doesNotMatch(source, /\bjoin\(/);
    }
    write(output.folder, "measure.mojo", measurement(functions));
    const program = buildMojo(join(output.folder, "measure.mojo"), ["-O3", "-I", output.folder, "-Xlinker", blocks]);
    const { code, out, errors } = limited(program, []);
    assert.equal(code, 0, out + errors);
    const found = new Map(out.trim().split("\n").map(line => line.split(" ")).map(([name, whose, time, made, result]) => [name + " " + whose, { time: Number(time), made: Number(made), result }]));
    const slow = [];
    for (const [name, , limit, waits] of functions) {
        const ours = found.get(name + " ours"), hand = found.get(name + " hand"), ratio = ours.time / hand.time;
        context.diagnostic(name + ": " + (ours.time / 1e6).toFixed(2) + " ms against " + (hand.time / 1e6).toFixed(2) + " ms, " + ratio.toFixed(3) + " against limit " + limit + ", blocks " + ours.made + " against " + hand.made);
        assert.equal(ours.result, hand.result, name);
        const raw = found.get(name + " raw");
        if (raw) {
            assert.equal(ours.result, raw.result, name);
            assert.ok(raw.time > 0 && ours.made <= raw.made, name);
            context.diagnostic("largeCut against byte offsets without position ownership checks " + (ours.time / raw.time).toFixed(3));
        }
        if (ratio > limit || ours.made > hand.made + (waits ? 1 : 0)) slow.push(name + " " + ratio.toFixed(2) + " " + ours.made + "/" + hand.made);
    }
    assert.deepEqual(slow, []);
});

function releasesAt(count) {
    const source = [
        'import { later } from "./turn";',
        'async function pending(): Task<void> { try { await later(); } finally { throw new Error("release"); } }',
        "class Part {",
        "    id: int32;",
        "    constructor(id: int32) { this.id = id; }",
        "    @drop end(this: mut<Part>): void { if (this.id > 0) { const task = pending(); } }",
        "}",
        "function check(stop: int32, id: int32): void { if (stop === id) throw new Error(\"body\"); }",
        "export function run(stop: int32): void {",
    ];
    for (let i = 1; i <= count; i++) source.push("    const p" + i + " = new Part(" + i + ");", "    check(stop, " + i + ");");
    source.push("}");
    const { projects } = projectsOf({ source, turn: true, accepted: ["run"], library: true });
    const entry = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    const text = entry.split(/\n(?=def )/).find(body => body.startsWith("def run("));
    assert.doesNotMatch(text, /finally:/);
    const calls = text.match(/\.release\(/g)?.length ?? 0;
    assert.equal(calls, count * (count + 1) / 2 + count);
    return text.split("\n").length;
}

test("the size of a run of releases grows at most linearly per exit", context => {
    let previous;
    for (const count of [10, 20, 40]) {
        const lines = releasesAt(count), perExit = lines / (count + 1);
        context.diagnostic(count + " owners, " + lines + " lines");
        if (previous !== undefined) assert.ok(perExit <= 2 * previous, "more than twice the lines per exit");
        previous = perExit;
    }
});

// All three non-scalar arms are pointers when lent. Only the two kinds of text need work after copying the words.
function unionOf(arms, count = 1) {
    const source = [
        "class Byte implements ImplicitlyCopyable { readonly n: uint8; constructor(n: uint8) { this.n = n; } }",
        "class Label implements ImplicitlyCopyable { readonly text: string; constructor(text: string) { this.text = text; } }",
        "class Pair implements ImplicitlyCopyable { readonly one: Byte | int32; constructor(one: Byte | int32) { this.one = one; } }",
        "type Value = " + arms + ";",
        "export function run(value: Value): Value { return value; }",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const types = projects[0].files.find(file => file.path.endsWith("tsonic_types.mojo")).text;
    const unions = types.split(/\n(?=\S)/).filter(item => item.startsWith("struct Union_"));
    assert.equal(unions.length, count);
    return unions.join("\n");
}

test("a union tests its tag once per operation and skips arms already copied in the words", () => {
    const scalar = unionOf("boolean | int32");
    assert.match(scalar, /copy: Self/);
    assert.doesNotMatch(scalar, /if copy.tag|__deinit__/);
    const bits = unionOf("Byte | int32 | null");
    assert.doesNotMatch(bits, /copy: Self|__deinit__/);
    assert.match(bits, /putbits\(self.words,/);
    const nested = unionOf("Pair | boolean", 2);
    assert.doesNotMatch(nested, /copy: Self|__deinit__/);
    const mixed = unionOf("Byte | int32 | Label | string | null");
    const methods = mixed.split("\n    def ");
    for (const [signature, tag, arms] of [["copy: Self", "copy", 2], ["loan: UnionLoan", "loan", 4], ["lent(", "self", 4], ["__deinit__", "self", 2]]) {
        const body = methods.find(part => part.includes(signature));
        assert.ok(body, signature);
        const tests = [...body.matchAll(/^        (if|elif) (\w+)\.tag == /gm)];
        assert.deepEqual(tests.map(test => test[1]), ["if", ...Array(arms - 1).fill("elif")], body);
        assert.ok(tests.every(test => test[2] === tag), body);
    }
});

test("a read-only call borrows an implicit copy unless a later input changes the source", () => {
    const folder = scratch("read");
    write(folder, "main.ts", `class Row implements ImplicitlyCopyable {
    name: string;
    constructor(name: string) { this.name = name; }
}
function first(row: Row, other: string): boolean { return row.name === other; }
function stable(row: Row): boolean { return first(row, "before"); }
function change(row: mut<Row>): string { row.name = "after"; return "before"; }
function changed(row: mut<Row>): boolean { return first(row, change(row)); }

export function main(): void {
    let row = new Row("before");
    if (!stable(row) || !changed(row) || row.name !== "after") throw new Error("wrong input");
}
`);
    const output = compileFolder(folder), source = output.files.find(file => file.path.endsWith("/main.mojo")).text;
    const routine = name => source.split(/\n(?=def )/).find(part => part.startsWith("def " + name + "("));
    assert.doesNotMatch(routine("stable"), /\.copy\(\)/);
    assert.match(routine("changed"), /\.copy\(\)/);
    const program = buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder]);
    const { code, errors } = limited(program, []);
    assert.equal(code, 0, errors);
});

test("source errors construct their message and place out of line", () => {
    const folder = scratch("failure");
    write(folder, "main.ts", `function check(ok: boolean): void {
    if (!ok) throw new Error("literal");
}
function problem(message: owned<string>): Error {
    return new Error(move(message));
}
export function main(): void {
    check(true);
    try { check(false); } catch (error) {
        const text = error.message + " with a message longer than inline storage";
        throw problem(move(text));
    }
}
`);
    const output = compileFolder(folder);
    const source = output.files.find(file => file.path.endsWith("/main.mojo")).text;
    assert.match(source, /makefailure\("literal", "main\.ts:2:\d+"\)/);
    assert.match(source, /makefailure\([^,^]+, "main\.ts:5:\d+"\)/);
    const program = buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder, "-O3"]);
    const { code, errors } = limited(program, []);
    assert.equal(code, 1, errors);
    assert.match(errors, /^Error: literal with a message longer than inline storage\n    at main\.ts:5:\d+\n$/);
});

test("only the last owner of a shared snapshot starts its release traversal", () => {
    const folder = scratch("snapshot");
    write(folder, "main.ts", `class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Item {
    log: Shared<Log>;
    constructor(log: Shared<Log>) { this.log = copy(log); }
    @drop end(this: mut<Item>): void { this.log.value.n.store(this.log.value.n.load() + 1); }
}
function release(value: owned<Shared<Shared<Item>[]> | null>): void {}
export function main(): void {
    const log = new Shared<Log>(new Log());
    const item = new Shared<Item>(new Item(log));
    const list: Shared<Item>[] = [move(item)];
    const snapshot = new Shared<Shared<Item>[]>(move(list));
    release(null);
    release(copy(snapshot));
    if (log.value.n.load() !== 0) throw new Error("early release");
    release(move(snapshot));
    if (log.value.n.load() !== 1) throw new Error("wrong release count");
}
`);
    const output = compileFolder(folder);
    const types = output.files.find(file => file.path.endsWith("tsonic_types.mojo")).text;
    const entries = types.split(/\n(?=def )/).filter(row => row.startsWith("def release_"));
    const optional = entries.find(row => row.includes("value: Optional[Shared[List["));
    const shared = entries.find(row => row.includes("value: Shared[List["));
    const item = entries.find(row => row.includes("value: Shared[Item"));
    assert.match(optional, /if value is None:[\s\S]*return[\s\S]*unsafe_take\(\)[\s\S]*release_\d+\(inner\^\)/);
    assert.match(shared, /startshared\(value\^, \d+\)[\s\S]*if releases is None:[\s\S]*return[\s\S]*runsteps\(releases\.unsafe_value\(\)\)/);
    assert.match(item, /releaseshared\(value\^\)/);
    for (const entry of [optional, shared, item]) assert.doesNotMatch(entry, /Releases\(/);
    const program = buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder]);
    const { code, errors } = limited(program, []);
    assert.equal(code, 0, errors);
});

test("spreading 100 MB costs at most 1.1 times an allocation and memcpy", context => {
    const output = pair("lists"), blocks = join(output.folder, "blocks.o");
    assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
    const program = buildMojo(join(output.folder, "spread.mojo"), ["-I", output.folder, "-O3", "-Xlinker", blocks]);
    const { code, out, errors } = limited(program, []);
    assert.equal(code, 0, out + errors);
    const [generated, native] = out.trim().split(" ").map(Number);
    context.diagnostic("100 MB spread " + generated / 1e6 + " ms, memcpy " + native / 1e6 + " ms, ratio " + (generated / native).toFixed(3));
    assert.ok(generated > 0 && native > 0 && generated <= 1.1 * native, out);
});

test("list extensions use the destination while a different prefix is still copied", () => {
    const source = [
        "class Log {",
        "    rows: int32[];",
        "    constructor() { this.rows = []; }",
        "    append(this: mut<Log>, n: int32): void { this.rows.add(n); this.rows = [...this.rows, n]; }",
        "}",
        "export function run(xs: mut<int32[][]>, i: uint32, n: int32): int32 {",
        "    let log = new Log(); log.append(n);",
        "    let a: int32[] = []; a = [...a, n];",
        "    xs[i].add(n);",
        "    a = [...log.rows, n];",
        "    return a[0] + xs[i][0];",
        "}",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /appendone\(this\.rows, n\)[\s\S]*beginsuffix\((\w+), 1, \w+\)[\s\S]*appendlist\(this\.rows, \1\^\)/);
    assert.match(text, /beginsuffix\((\w+), 1, \w+\)[\s\S]*appendlist\(a, \1\^\)/);
    const selected = text.match(/var (\w+): .* = lendmut\(checkedelement\(viewlist\(xs\),/);
    assert.ok(selected, text);
    assert.ok(text.includes("appendone(" + selected[1] + "[], n)"), text);
    assert.equal(text.match(/appendcopied\(/g)?.length, 1, text);
});

test("text writes keep the checks and only reuse matching selections", () => {
    const source = [
        "export function run(xs: mut<string[]>, i: uint32, j: uint32, part: string): void {",
        "    xs[i] = xs[i] + part;",
        "    xs[i] = xs[j] + part;",
        "    xs[i] += part;",
        "}",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    // A second evaluation of i is a distinct save. Only += uses one address.
    assert.equal(text.match(/checkindex\(/g)?.length, 2, text);
    assert.equal(text.match(/checkedelement\(/g)?.length, 3, text);
    assert.equal(text.match(/\+= part/g)?.length, 1, text);
    assert.equal(text.match(/\bjoin\(/g)?.length, 2, text);
});

test("list growth stages completed reads and copies a prefix still read by the suffix", () => {
    const source = [
        "class Held {",
        "    data: borrow<Slice<uint8>>;",
        "    constructor(data: Slice<uint8>) { this.data = data; }",
        "}",
        "class Buffer {",
        "    data: uint8[];",
        "    constructor() { this.data = []; }",
        "    receive(this: mut<Buffer>, input: Slice<uint8>, a: uint32, b: uint32): void {",
        "        this.data = [...this.data, ...input.slice(a, b)];",
        "    }",
        "}",
        "export function run(xs: mut<uint8[]>, ys: uint8[]): void {",
        "    xs = [...xs, ...ys];",
        "    const view = xs.slice(1);",
        "    xs = [...xs, ...view]; xs = [...xs, ...xs]; xs = [...xs, ...xs.slice(1)];",
        "    let local: uint8[] = [1, 2];",
        "    const held = new Held(local);",
        "    local = [...local, ...held.data.slice(1)];",
        "    let b = new Buffer(); b.receive(ys, 0, ys.count);",
        "}",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(text.match(/appendlist\(xs, /g)?.length, 2, text);
    assert.match(text, /appendlist\(this\.data, /);
    assert.match(text, /appendlist\(local, /);
    assert.equal(text.match(/beginsuffix\(/g)?.length, 4, text);
    assert.equal(text.match(/appendcopied\(/g)?.length, 8, text);
});

test("the suffix can be a different owned field of the same receiver", () => {
    const source = [
        "class Writer {",
        "    output: string; unit: string; xs: uint8[]; ys: uint8[];",
        '    constructor() { this.output = ""; this.unit = "  "; this.xs = []; this.ys = [1]; }',
        "    put(this: mut<Writer>): void {",
        "        this.output += this.unit; this.xs = [...this.xs, ...this.ys];",
        "    }",
        "}",
        "export function run(): string { let w = new Writer(); w.put(); return w.output; }",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /var (\w+): String = this\.unit\s+this\.output \+= \1/);
    assert.match(text, /beginsuffix\((\w+), 0, \w+\)\s+var (\w+): .* = viewlist\(this\.ys\)\s+appendcopied\(\1, 0, \2\)\s+appendlist\(this\.xs, \1\^\)/);
    assert.doesNotMatch(text, /\bjoin\(/);
});

function optionOutput(source) {
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    return projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
}

function narrowed(type, initial, action, explicit) {
    const value = explicit ? "move(next)" : "next";
    const field = { string: "characterCount", Position: "code ?? 0", "Shared<int32>": "value", "int32[]": "count" };
    const returns = action === "field" ? (type === "Shared<int32>" ? "int32" : "uint32") : action === "list" ? "uint32" : type;
    const absent = returns === type ? initial : "0";
    const lines = {
        local: ["const x = " + value + ";", "return move(x);"],
        variable: [`let x: ${type} = ${initial};`, "x = " + value + ";", "return move(x);"],
        field: ["let box = new Box();", "box.field = " + value + ";", "return box.field." + field[type] + ";"],
        list: [`const xs: ${type}[] = [${value}];`, "return xs.count;"],
        argument: ["return consume(" + value + ");"],
        result: ["return " + value + ";"],
    };
    const source = [];
    if (action === "field") source.push(`class Box { field: ${type}; constructor() { this.field = ${initial}; } }`);
    if (action === "argument") source.push(`function consume(x: owned<${type}>): ${type} { return move(x); }`);
    return source.concat([
        `function make(present: boolean): ${type} | null { if (!present) return null; return ${initial}; }`,
        `export function run(present: boolean): ${returns} {`,
        "    const next = make(present);",
        `    if (next === null) return ${absent};`,
        ...lines[action].map(line => "    " + line),
        "}",
    ]);
}

test("a narrowed optional copies or transfers exactly once as checked", () => {
    const types = [["string", '"text"', false], ["Position", '"ab".start', false],
        ["Shared<int32>", "new Shared<int32>(7)", true], ["int32[]", "[2, 3]", true]];
    for (const [type, initial, explicit] of types) {
        for (const action of ["local", "variable", "field", "list", "argument", "result"]) {
            const text = optionOutput(narrowed(type, initial, action, explicit));
            const where = type + " " + action + "\n" + text;
            assert.equal(text.match(/takeoption\(next\^\)/g)?.length ?? 0, explicit ? 1 : 0, where);
            assert.equal(text.match(/next\.unsafe_value\(/g)?.length ?? 0, explicit ? 0 : 1, where);
        }
    }
});

test("only the jumps that cross a loop need storage for the transferred owner", async () => {
    let direct = 0, outer = 0;
    for await (const row of emittedCases("ownership/control/jump-transfers:")) {
        assert.equal(row.failed, undefined, row.name);
        const text = row.projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
        if (row.name.endsWith(":move-before-direct")) {
            assert.match(text, /var part: Token = Token\(/);
            assert.doesNotMatch(text, /var part: Space\[/);
            direct++;
        } else {
            assert.match(text, /var part: Space\[(Token|Pair)\]/, row.name);
            outer++;
        }
    }
    assert.deepEqual([direct, outer], [1, 8]);
});

test("an optional in a suspended frame keeps the checked copy or transfer", async () => {
    const seen = [];
    for await (const row of emittedCases("concurrency/waiting/optional-owners:")) {
        assert.equal(row.failed, undefined, row.name);
        const text = row.projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
        const type = row.name.split(":")[1].split("-")[1];
        const storage = type === "text" || type === "position" ? "Keep" : "Space";
        assert.ok(text.includes("var next: " + storage + "[Optional["), row.name);
        const moves = type === "shared" || type === "list";
        assert.equal(text.match(/takeoption\(frame\.next\.take\(\)\)/g)?.length ?? 0, moves ? 1 : 0, row.name);
        assert.equal(text.match(/frame\.next\.at\(\)\.unsafe_value\(/g)?.length ?? 0, moves ? 0 : 1, row.name);
        seen.push(row.name);
    }
    assert.equal(seen.length, 8);
});

test("a narrowed position is read before the copy into a field", () => {
    const text = optionOutput([
        "class Reader {",
        "    at: Position; code: uint32;",
        "    constructor(text: string) { this.at = text.start; this.code = 0; }",
        "    take(this: mut<Reader>): void {",
        "        const next = this.at.next();",
        '        if (next === null) throw new Error("end");',
        "        this.code = next.code ?? 1114112;",
        "        this.at = next;",
        "    }",
        "}",
        "export function run(text: string): uint32 { let r = new Reader(text); r.take(); return r.code; }",
    ]);
    assert.match(text, /codeatplace\(next\.unsafe_value\(\)\)[\s\S]*this\.at = next\.unsafe_value\(\)/);
});

test("a final read can share a statement with another read", () => {
    const text = optionOutput([
        "export function run(next: owned<string | null>): string[] {",
        "    if (next === null) return [];",
        "    return [next, next];",
        "}",
    ]);
    assert.match(text, /\[next\.unsafe_value\(\), next\.unsafe_value\(\)\]/);
});

test("a narrowed optional remains in place for a loan, another round, a copy or a finalizer", () => {
    for (const [input, body] of [
        ["string | null", "return next;"],
        ["owned<string | null>", "return copy(next);"],
        ["owned<string | null>", 'let x = ""; for (let i: int32 = 0; i < 2; i += 1) x = next; return x;'],
        ["owned<string | null>", 'try { return next; } finally { if (next === "x") throw new Error("x"); }'],
    ]) {
        const text = optionOutput([
            "export function run(next: " + input + "): string {",
            '    if (next === null) return "";',
            "    " + body,
            "}",
        ]);
        assert.doesNotMatch(text, /takeoption\(next\^\)/);
        assert.match(text, /next\.unsafe_value\(/);
    }
});

test("a spare reading input keeps the original through the call, in either order", () => {
    for (const inputs of ["x: string, y: owned<string>", "x: owned<string>, y: string"]) {
        const text = optionOutput([
            "function pair(" + inputs + "): string { return x + y; }",
            "export function run(next: owned<string | null>): string {",
            '    if (next === null) return "";',
            "    return pair(next, next);",
            "}",
        ]);
        assert.doesNotMatch(text, /takeoption\(next\^\)/);
        assert.match(text, /next\.unsafe_value\(/);
    }
});

test("next is inlined only for a single generator without another branch", () => {
    const source = [
        "function* first(): Sequence<int32> { yield 1; }",
        "function* second(): Sequence<int32> { yield 2; }",
        "export function sum(b: boolean): int32 {",
        "    let n: int32 = 0;",
        "    for (const x of CHOICE) n += x;",
        "    return n;",
        "}",
    ].join("\n");
    for (const [choice, single] of [["first()", true], ["(b ? first() : second())", false]]) {
        const { projects } = projectsOf({ source: source.replace("CHOICE", choice), accepted: ["sum"], library: true });
        const text = projects[0].files.find(file => file.path === "tsonic_types.mojo").text;
        assert.match(text, /def next\(/);
        assert.equal(/@always_inline\s+def next\(/.test(text), single, text);
        assert.doesNotMatch(text, /@always_inline\s+def release\(/);
    }
});

test("nested subscripts and moved prefixes keep their checks and ownership", () => {
    const source = [
        "class Item { @drop close(this: mut<Item>): void {} }",
        "export function run(xs: mut<string[][]>, i: uint32, j: uint32, text: string): void {",
        "    xs[i][j + 1] = xs[i][j + 1] + text;",
        "    let values: string[] = [text];",
        "    let names: string[] = [];",
        "    names = [...move(values), \"abc\"];",
        "    let items: Item[] = [];",
        "    items = [...move(items), new Item()];",
        "}",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(text.match(/checkindex\(/g)?.length, 3, text);
    assert.equal(text.match(/checkedelement\(/g)?.length, 1, text);
    assert.equal(text.match(/\bjoin\(/g)?.length, 1, text);
    assert.equal(text.match(/appendlist\(/g)?.length, 2, text);
    assert.doesNotMatch(text, /\.extend\(|\+= text/);
});

test("a call returning a suffix cannot become an extension of the full list", () => {
    const source = [
        "class Offset { at: uint32; constructor(at: uint32) { this.at = at; } }",
        "function suffix(xs: Slice<string>, start: Offset): borrow<Slice<string>, xs> {",
        "    return xs.slice(start.at);",
        "}",
        "export function run(tail: string): string {",
        "    let xs: string[] = [\"first\", \"second\"];",
        "    const offset = new Offset(1);",
        "    xs = [...suffix(xs, offset), tail];",
        "    return xs[0];",
        "}",
    ];
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /suffix\(viewlist\(xs\), offset\)/);
    assert.match(text, /appendcopied\(/);
    assert.doesNotMatch(text, /xs\.(append|extend)\(/);
});

test("a short float interpolation uses no heap blocks", context => {
    const output = pair("operations");
    const blocks = join(output.folder, "blocks.o");
    assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
    write(output.folder, "number.mojo", `from std.ffi import external_call
from tsonic_program.app.main import floatText

def main():
    var value = Float64(external_call["tsonic_unknown", Int](125)) / 10.0
    var before = external_call["tsonic_blocks_made", Int]()
    var result = floatText(value)
    var made = external_call["tsonic_blocks_made", Int]() - before
    print(made, result)
`);
    const app = buildMojo(join(output.folder, "number.mojo"), ["-I", output.folder, "-O3", "-Xlinker", blocks]);
    const { code, out, errors } = limited(app, []);
    assert.equal(code, 0, errors);
    context.diagnostic("blocks and text " + out.trim());
    assert.equal(out.trim(), "0 12.5");
});
