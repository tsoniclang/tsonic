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

function deviceBody(source) {
    return source.slice(source.indexOf("fn device0("), source.indexOf("override threadsX"));
}

function shader(name, half = false, excluded = false) {
    const text = client.closed(name, half, excluded, 0);
    const features = [];
    if (name === "captures" || (name === "choice" && half)) features.push("float16");
    if (["captures", "signed", "unsigned"].includes(name)) features.push("int64");
    assert.equal(validate(text, features), null, text);
    return text;
}

test("closed float arithmetic keeps conversion and bounds faults", () => {
    const text = shader("single");
    assert.ok(text.includes("let lhs0: f32 = bitcast<f32>(1065353216u);\nlet rhs0: f32 = bitcast<f32>(1065353216u);\nv0 = (lhs0 / rhs0);"));
    assert.match(text, /note\(1u\);[\s\S]*note\(2u\);/);
    assert.equal(client.closed("single", false, false, Buffer.byteLength(text.slice(0, text.indexOf("note(2u)")))), "diagnostic at 2");
});

test("feature selection removes unused half types and enables", () => {
    const no = shader("choice");
    assert.doesNotMatch(no, /f16/);
    assert.equal(deviceBody(no), "fn device0() {\nvar jump:u32; var resumeLoop:bool;\n}\n");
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

test("wide arithmetic preserves both words and needs the feature", () => {
    for (const name of ["signed", "unsigned"]) {
        assert.equal(client.closed(name, false, false, 0), "missing feature");
        const text = shader(name, true);
        assert.ok(text.includes("(u64(1u) << 32u) | u64(2u)"));
        assert.ok(validate(text));
    }
    assert.match(client.closed("signed", false, true, 0), /shader-int64/);
});

test("packed captures use aligned shader offsets", () => {
    const text = shader("captures", true);
    assert.equal(deviceBody(text), [
        "fn device0(a0: u32, a1: f16, a2: u64) {",
        "var v0: u32;", "var v1: f16;", "var v2: u64;",
        "v0 = a0;", "v1 = a1;", "v2 = a2;",
        "var jump:u32; var resumeLoop:bool;", "}", "",
    ].join("\n"));
    assert.ok(text.includes("device0(decode0(0u), decode1(2u), decode2(8u));"));
    assert.ok(text.includes("read_captures(p + 4u, 4294967295u)"));
});

test("linked errors map to the native bytes and the selected call", () => {
    assert.equal(deviceBody(shader("link")), "fn device0() {\nvar jump:u32; var resumeLoop:bool;\nlinked();\n}\n");
    assert.equal(client.closed("missing", false, false, 0), "Missing or ambiguous shader link at 0");
    const invalid = client.closed("invalid", false, false, 0);
    const error = validate(invalid);
    assert.ok(error);
    const start = Buffer.byteLength("fn linked() { /* π */ ");
    assert.equal(client.closed("invalid", false, false, error.offset), "0/0/" + start);
});


test("the common shader profile excludes unsupported formats and atomic widths", () => {
    for (const feature of ["atomic64", "float64", "bfloat16"]) {
        assert.equal(client.closed(feature, false, false, 0), "Unsupported device feature " + feature);
    }
});
