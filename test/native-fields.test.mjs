// Link a class even when the application never selects the field.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { limited } from "./support/build.mjs";
import test from "node:test";
import { placed, run } from "./support/command.mjs";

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
    const exports = { "src/weights.ts": ["start", "weigh"] };
    writeFileSync(join(at, "tsonic.json"), JSON.stringify({ targets: { mojo: { exports } } }));
    writeFileSync(join(at, "src/weights.ts"), [
        "class Earlier { weigh(): uint32 { return 6; } }",
        "export function start(): uint32 { const a = new Earlier(); return a.weigh(); }",
        "export type Row = { grams: uint32 };",
        "export type Other = Row;",
        "export function weigh(): Row { return { grams: 3 }; }",
    ].join("\n"));
    const { code, errors } = run(at, "build");
    assert.equal(code, 0, errors);
    const root = join(at, "out/mojo");
    const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
    assert.deepEqual(manifest.types.map(row => row.name), ["Row"]);
    assert.deepEqual(manifest.types[0].aliases, ["Other"]);
    assert.deepEqual(manifest.types[0].parts, ["grams: uint32"]);
    const entry = manifest.exports.find(row => row.name === "weigh");
    assert.equal(entry.symbol, "weigh");
    writeFileSync(join(at, "use.mojo"), [
        "from " + entry.module + " import weigh",
        "from tsonic_types import Row, Other",
        "",
        "def main():",
        "    var first: Row = weigh()",
        "    var second: Other = first^",
        "    print(second.grams)",
    ].join("\n") + "\n");
    const called = limited(join(at, ".pixi/envs/default/bin/mojo"), ["run", "-I", root, "use.mojo"], { cwd: at });
    assert.equal(called.code, 0, called.errors);
    assert.equal(called.out.trim(), "3");
});
