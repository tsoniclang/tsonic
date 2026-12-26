import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
import { sources, wgsl, withWgsl } from "../../bootstrap/sources.mjs";

let client;
before(async () => { client = await compileClient("test/wgsl/client.tsonic.ts"); });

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
