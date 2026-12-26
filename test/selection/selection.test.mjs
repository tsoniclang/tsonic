import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";

const { build } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

function input(module, text) {
    const path = module + ".ts";
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text) };
}

function example() {
    const edge = input("edge", "export declare function tick(): int32;");
    const facts = { fails: false, thread: "any", requires: "nothing", inputs: [] };
    edge.named = [{ name: "tick", id: "edge#tick", facts }];
    const entry = input("entry", 'import { tick } from "./edge"; export function run(): int32 { return tick(); }');
    const project = { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits };
    const checked = api.checkSource(build(api, project));
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    return { program: checked.program, options };
}

test("the native link uses the declaration identity and guards the synchronous call", () => {
    const { program, options } = example();
    const [site] = api.externals(program);
    assert.equal(site.id, "edge#tick");
    assert.equal(site.result.type, "i32");
    const missing = api.emitRust(program, options);
    assert.equal(missing.project, null);
    assert.equal(missing.diagnostic.code, "RUST_LINK");
    assert.equal(missing.diagnostic.site.source, site.source);
    assert.equal(missing.diagnostic.site.start, site.start);
    api.linkFunction(options, site.id, "native::tick");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", false);
    const { project, diagnostic } = api.emitRust(program, options);
    assert.equal(diagnostic, null);
    assert.match(project.files.find(row => row.path === "lib.rs").text, /tsonic_runtime::native\(\|\| native::tick\(\)\)/);
});

test("wrong conversion count, path and effect fail at the declaration", () => {
    for (const [path, count, error] of [["native::tick", 0, "none"], ["tick()", 1, "none"], ["tick", 1, "failure"]]) {
        const { program, options } = example();
        api.linkFunction(options, "edge#tick", path);
        if (count) api.linkValue(options, "direct");
        api.linkNeeds(options, error, false);
        const { diagnostic, project } = api.emitRust(program, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "RUST_LINK");
        assert.ok(diagnostic.site);
    }
});

test("a Rust string conversion keeps ordinary errors at the external boundary", () => {
    const edge = input("edge", "export declare function read(path: string): string;");
    edge.named = [{
        name: "read", id: "edge#read",
        facts: { fails: true, thread: "program", requires: "nothing", inputs: [{}] },
    }];
    const entry = input("entry", 'import { read } from "./edge"; export function run(path: string): string { return read(path); }');
    const source = { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits };
    const checked = api.checkSource(build(api, source));
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#read", "std::fs::read_to_string");
    api.linkValue(options, "str");
    api.linkValue(options, "string");
    api.linkNeeds(options, "display", false);
    const { project, diagnostic } = api.emitRust(checked.program, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /std::fs::read_to_string\(.*\.as_str\(\)/);
    assert.match(root, /map_err\(\|error\| tsonic_runtime::fault::from_native/);
    assert.match(root, /tsonic_runtime::Text::from/);
});

test("duplicate and unfinished links fail only for selected declarations", () => {
    for (const count of [0, 2]) {
        const { program, options } = example();
        if (!count) api.linkFunction(options, "edge#tick", "native::tick");
        for (let i = 0; i < count; i++) {
            api.linkFunction(options, "edge#tick", "native::tick");
            api.linkValue(options, "direct");
            api.linkNeeds(options, "none", false);
        }
        const result = api.emitRust(program, options);
        assert.equal(result.project, null);
        assert.equal(result.diagnostic.code, "RUST_LINK");
        assert.ok(result.diagnostic.site);
    }
});
