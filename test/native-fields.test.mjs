// Link a class even when the application never selects the field.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { limited } from "./support/build.mjs";
import test from "node:test";
import { builtBy, placed, run } from "./support/command.mjs";

const greeter = { name: "greeter", version: "0.3.0", tsonic: "test/command/greeter" };

for (const [field, problem] of [
    ["sum: uint32;", null],
    ["private hidden: int32;", null],
    ["sum: int32;", /field Meter\.sum needs Int32 in Mojo, found UInt32/],
    ["absent: uint32;", /struct Meter has no public field absent/],
]) test("a native field declaration with " + field, () => {
    const at = placed("meter " + field.replaceAll(/[^a-z0-9]/g, "_"),
        "test/command/natives", [greeter], "src/clock.ts", text => text.replace("class Meter {", "class Meter {\n    " + field));
    const { code, errors } = run(at, "build");
    assert.equal(code, problem === null ? 0 : 1, errors);
    if (problem !== null) {
        assert.match(errors, /src\/clock\.ts:8:5 MOJO_LINK /);
        assert.match(errors, problem);
    }
});

test("a public field uses the arguments of its generic native struct", () => {
    const at = placed("public items", "test/command/types", [], "src/box.ts", text => text.replace("private items:", "items:"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
});

test("a field with the wrong generic argument fails at the declaration", () => {
    const at = placed("wrong items", "test/command/types", [], "src/box.ts", text => text.replace("private items: T[]", "items: T[][]"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 1, errors);
    assert.match(errors, /src\/box\.ts:2:5 MOJO_LINK .*items needs List\[List\[/);
});

test("a Mojo caller imports a library by its public function and record aliases", () => {
    const at = placed("public names", "test/command/hello", []);
    const source = [
        "export type Row = { grams: uint32 };",
        "export type Other = Row;",
        "export function weigh(): Row { return { grams: 3 }; }",
    ].join("\n");
    const root = join(at, "out/mojo");
    function build(text, names) {
        const exports = { "src/weights.ts": names };
        writeFileSync(join(at, "tsonic.json"), JSON.stringify({ targets: { mojo: { exports } } }));
        writeFileSync(join(at, "src/weights.ts"), text);
        const { code, errors } = run(at, "build");
        assert.equal(code, 0, errors);
        const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
        const row = manifest.types.find(type => type.name === "Row");
        assert.deepEqual(row.aliases, ["Other"]);
        assert.deepEqual(row.parts, ["grams: uint32"]);
        const entry = manifest.exports.find(value => value.name === "weigh");
        assert.equal(entry.symbol, "weigh");
        return entry.module;
    }
    const module = build(source, ["weigh"]);
    writeFileSync(join(at, "use.mojo"), [
        "from " + module + " import weigh",
        "from tsonic_types import Row, Other",
        "",
        "def main():",
        "    var first: Row = weigh()",
        "    var second: Other = first^",
        "    print(second.grams)",
    ].join("\n") + "\n");
    function client() {
        const called = limited(join(at, ".pixi/envs/default/bin/mojo"), ["run", "-I", root, "use.mojo"], { cwd: at });
        assert.equal(called.code, 0, called.errors);
        assert.equal(called.out.trim(), "3");
    }
    client();
    const earlier = [
        "class Earlier { weigh(): uint32 { return 6; } }",
        "export function start(): uint32 { const a = new Earlier(); return a.weigh(); }",
        source,
    ].join("\n");
    assert.equal(build(earlier, ["start", "weigh"]), module);
    client();
});

test("a native union arm keeps its provider alignment through a loan and a move", () => {
    const at = placed("aligned arm", "test/command/hello", [], "src/main.ts", () => [
        'import { Meter } from "./meter";',
        "function get(x: Meter | int32): uint32 { if (is<Meter>(x)) return x.total(); return 0; }",
        "function use(x: owned<Meter | int32>): void {",
        '    if (get(x) !== 42) throw new Error("wrong arm");',
        "    if (is<Meter>(x)) { const item = move(x);",
        '        if (item.total() !== 42) throw new Error("wrong move"); }',
        "}",
        "export function main(): void { use(new Meter(42)); }",
    ].join("\n"));
    writeFileSync(join(at, "src/meter.ts"), "export declare class Meter { constructor(n: uint32); total(): uint32; }\n");
    writeFileSync(join(at, "src/__init__.mojo"), "");
    writeFileSync(join(at, "src/meter.rules.json"), JSON.stringify({
        Meter: { category: "owner", release: "platform" },
        "Meter.constructor": { fails: false, requires: "nothing", inputs: [{}], thread: "program" },
        "Meter.total": { fails: false, requires: "nothing", inputs: [], thread: "program", receiver: { escapes: "no" } },
    }));
    writeFileSync(join(at, "src/meter.mojo"), [
        "@align(64)",
        "struct Meter(Movable):",
        "    var n: UInt32",
        "    def __init__(out self, n: UInt32):",
        "        self.n = n",
        "    def total(self) -> UInt32:",
        "        return self.n if Int(Pointer(to=self)) % 64 == 0 else 0",
        "    def __deinit__(deinit self):",
        '        print("end", self.n)',
    ].join("\n") + "\n");
    const { code, out, errors } = builtBy(at);
    assert.equal(code, 0, errors);
    assert.equal(out, "end 42\n");
});
