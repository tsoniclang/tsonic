import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { sources, wgsl, withWgsl } from "../../bootstrap/sources.mjs";

import { validate } from "./validator.mjs";

let client;
before(async () => { client = await compileClient("test/wgsl/client.tsonic.ts", { roots: ["test/wgsl/closed.tsonic.ts"] }); });

test("layout, offset and product limits", () => assert.ok(client.limits()));
test("views use allocation identity and half-open ranges", () => assert.ok(client.aliases()));
test("packed neighbours share a binding", () => assert.ok(client.packed()));
test("implicit grids preserve participation", () => assert.ok(client.dispatch()));
test("disabled outer paths do not query nested features", () => assert.ok(client.guards()));
test("ranges and budgets count UTF-8 bytes", () => assert.ok(client.ranges()));
test("fault notes start at one and the tree preserves failure", () => assert.ok(client.notes()));
test("signed narrow lanes and contested storage", () => assert.ok(client.lanes()));
test("ambiguous native links and excluded features", () => assert.ok(client.links()));

test("only participating backends import WGSL and each host type has one identity", async () => {
    const files = new Map(), imports = new Map();
    const input = withWgsl({ extend(add, map) { map("@platform/core", "platform/core.ts"); } });
    await input.extend((path, bytes) => files.set(path, bytes.toString()), (name, path) => {
        assert.ok(!imports.has(name));
        imports.set(name, path);
    });
    assert.deepEqual([...files.keys()], wgsl);
    assert.ok(!sources.some(file => file.startsWith("wgsl/")));
    assert.equal(imports.get("@program/rows/program"), "program/rows/program.ts");
    for (const text of files.values()) assert.doesNotMatch(text, /from "\.\.\//);
});

function shader(name, half = false, excluded = false) {
    const text = client.closed(name, half, excluded, 0);
    assert.equal(validate(text, half ? ["float16"] : []), null, text);
    return text;
}

test("closed float arithmetic keeps conversion and bounds faults", () => {
    const text = shader("single");
    assert.match(text, /v0 = \(bitcast<f32>\(1065353216u\) \/ bitcast<f32>\(1065353216u\)\);/);
    assert.match(text, /note\(1u\);[\s\S]*note\(2u\);/);
    assert.equal(client.closed("single", false, false, Buffer.byteLength(text.slice(0, text.indexOf("note(2u)")))), "diagnostic at 2");
});

test("feature selection removes unused half types and enables", () => {
    const no = shader("choice");
    assert.doesNotMatch(no, /f16/);
    const yes = shader("choice", true);
    assert.match(yes, /^enable f16;/);
    assert.equal(yes.match(/enable f16;/g).length, 1);
    assert.match(yes, /var v0: f16;/);
    assert.ok(validate(yes));
});

test("recursion is diagnosed only in a selected branch", () => {
    assert.equal(shader("recursive", false, true), shader("choice"));
    assert.equal(client.closed("recursive", true, false, 0), "Selected recursive device call at 0");
});
