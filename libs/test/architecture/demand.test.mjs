import assert from "node:assert/strict";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { consumer } from "./demand-source.mjs";
import { checkDemand } from "./demand.mjs";

const request = 'import { read as fetchBytes } from "platform:io";\n';
const body = "export function work(): void { fetchBytes(); }";
const operation = {
    inputs: [],
    result: "void",
    fails: true,
    reenters: false,
    requires: "nothing",
    thread: "any",
    demand: "common/src/sample.ts#fetchBytes",
    reason: "Read the selected host endpoint.",
};

function consumerCases() {
    const seen = source => consumer(source, "fetchBytes", "io", "read");
    assert(seen(request + body));
    assert(!seen(request));
    assert(!seen(request + 'const a = "fetchBytes()"; // fetchBytes()'));
    assert(!seen(request + "/* fetchBytes(); */"));
    assert(!seen(request + "export { fetchBytes };"));
    assert(!seen(request + "function f(): void { other.fetchBytes(); }"));
    assert(!seen(request.replace("import", "import type") + body));
    assert(!seen(request.replace("platform:io", "platform:other") + body));
    assert.throws(() => seen(request + "function f(fetchBytes: () => void): void { fetchBytes(); }"), /shadowed/);
}

function methodCases() {
    const header = 'import { Pointer as Address } from "platform:pointers";';
    const accepts = source => consumer(header + source, "Address.read", "pointers", "Pointer.read");
    assert(accepts("class Box<T> { first: Address<T>; use() { return this.first.read(); } }"));
    assert(accepts("function use<T>(p: Address<T>) { return p.read(); }"));
    assert(!accepts("function use<T>(p: Other<T>) { return p.read(); }"));
    assert(!accepts("function use<T>(p: Address<T>) { return p.read; }"));
    assert(!accepts("class A { first: Address<T>; } class B { use() { this.first.read(); } }"));
    assert(!accepts("function f(p: Address<T>) {} function g(p: Other<T>) { p.read(); }"));
    assert(!accepts("class A { first: Address<T>; use() { this.first.write(); } }"));
    assert(!accepts("class A { first: Address<T>; use() { other.first.read(); } }"));
}

function forwardedCases() {
    using workspace = mkdtempDisposableSync(join(tmpdir(), "tsonic-forward-"));
    const root = workspace.path;
    mkdirSync(join(root, "common/src"), { recursive: true });
    mkdirSync(join(root, "common/contracts"));
    const put = (name, text) => writeFileSync(join(root, "common/src", name + ".ts"), text);
    const read = { ...operation, targets: ["js", "csharp"], via: "./owner" };
    writeFileSync(join(root, "common/contracts/io.json"), JSON.stringify({ read }));
    const valid = 'export { read } from "platform:io";';
    const caller = request.replace("platform:io", "./owner");
    put("owner.js", valid);
    put("owner.csharp", valid);
    put("sample", caller + body);
    assert.equal(checkDemand(root).requested, 1);
    for (const change of ["readNothing", "other as read", "type read"]) {
        put("owner.csharp", valid.replace("read", change));
        assert.throws(() => checkDemand(root), /No consuming call/);
    }
    put("owner.csharp", valid.replace("io", "other"));
    assert.throws(() => checkDemand(root), /No consuming call/);
    const direct = request + "export function read(): void { fetchBytes(); }";
    put("owner.csharp", direct);
    assert.equal(checkDemand(root).requested, 1);
    for (const change of [
        direct.replace("platform:io", "platform:other"),
        direct.replace("read as", "write as"),
        direct.replace("import", "import type"),
        direct.replace("function read", "function readMore"),
        direct.replace("void", "int32"),
        direct.replace("fetchBytes();", "fetchBytes(0);"),
        direct.replace("fetchBytes();", "fetchBytes(); fetchBytes();"),
        direct.replace("fetchBytes();", "return fetchBytes();"),
    ]) {
        put("owner.csharp", change);
        assert.throws(() => checkDemand(root), /No consuming call/);
    }
    put("owner.csharp", valid);
    put("sample", caller);
    assert.throws(() => checkDemand(root), /No consuming call/);
    put("sample", request + body);
    assert.throws(() => checkDemand(root), /No consuming call/);
}

function boundaryCases() {
    using workspace = mkdtempDisposableSync(join(tmpdir(), "tsonic-demand-"));
    const root = workspace.path;
    const put = (file, data) => {
        mkdirSync(dirname(join(root, file)), { recursive: true });
        writeFileSync(join(root, file), data);
    };
    assert.equal(checkDemand(root).requested, 0);
    put("common/contracts/io.json", JSON.stringify({ read: operation }));
    put("common/src/sample.ts", request);
    assert.throws(() => checkDemand(root), /No consuming call/);
    put("common/src/sample.ts", request + body);
    assert.throws(() => checkDemand(root, ["platform-mojo"]), /Missing supplier/);
    const restrict = targets => put("common/contracts/io.json", JSON.stringify({ read: { ...operation, targets } }));
    for (const invalid of [[], ["js", "js"], ["other"], [["js"]], null, "js"]) {
        restrict(invalid);
        assert.throws(() => checkDemand(root), /Invalid contract targets/);
    }
    restrict(["mojo", "js"]);
    assert.equal(checkDemand(root, ["platform-rust", "platform-csharp"]).requested, 1);
    assert.throws(() => checkDemand(root, ["platform-js"]), /Missing supplier platform-js/);
    assert.throws(() => checkDemand(root, ["platform-mojo"]), /Missing supplier platform-mojo/);
    put("common/src/sample.ts", request);
    assert.throws(() => checkDemand(root, ["platform-rust"]), /No consuming call/);
    put("common/src/sample.ts", request + body);
    put("common/contracts/io.json", JSON.stringify({ read: operation }));
    assert.throws(() => checkDemand(root, ["platform-rust"]), /Missing supplier platform-rust/);
    put("platform/mojo/src/io.ts", "export function read(): void {}");
    put("platform/rust/src/other.ts", "export function available(): void {}");
    assert.equal(checkDemand(root, ["platform-mojo"]).supplied, 2);
    put("platform/mojo/src/io.ts", 'export { fetch as read } from "service:fs/watch";');
    put("service/src/fs/watch.ts", 'import { poll as next } from "../bridge/watch"; export { next as fetch };');
    const leaf = "service/src/bridge/watch.ts";
    put(leaf, "export declare function poll(): void;");
    assert.equal(checkDemand(root, ["platform-mojo"]).supplied, 2);
    put("service/src/bridge/reader.ts", "export function poll(): void {}");
    put("service/src/bridge/second.ts", "export function poll(): void {}");
    for (const invalid of [
        "export function other(): void {}",
        'export type { poll } from "./reader";',
        'export { fetch as poll } from "../fs/watch";',
        'export * from "./reader"; export * from "./second";',
    ]) {
        put(leaf, invalid);
        assert.throws(() => checkDemand(root, ["platform-mojo"]), /Missing supplier platform-mojo/);
    }
    put("platform/rust/src/other.ts", 'import type { Owner } from "common:stream"; export function take(): void {}');
    assert.throws(() => checkDemand(root), /cannot depend on common/);
    put("platform/rust/src/other.ts", "export function available(): void {}");
    for (const file of [
        "modules/node/native/src/crypto/native.ts",
        "modules/js/native/src/crypto.ts",
        "modules/js/native/src/intl/dates.ts",
        "modules/node/native/src/intl/icu.ts",
        "modules/node/native/src/intl.ts",
    ]) {
        put(file, request);
        assert.throws(() => checkDemand(root), /imports platform directly/);
        put(file, "");
    }
    put("modules/node/native/src/crypto-extra.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("modules/node/native/src/crypto-extra.ts", "");
    put("modules/node/native/src/sample.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("modules/node/native/src/sample.ts", "");
}

consumerCases();
methodCases();
forwardedCases();
boundaryCases();
console.log(checkDemand(resolve(import.meta.dirname, "../.."), process.argv.slice(2)));
