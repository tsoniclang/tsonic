import assert from "node:assert/strict";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { consumer } from "./demand-source.mjs";
import { checkDemand } from "./demand.mjs";

const request = 'import { read as fetchBytes } from "platform:io";\n';
const body = "export function work(): void { fetchBytes(); }";
const operation = {
    inputs: [], result: "void", fails: true, reenters: false, requires: "nothing", thread: "any",
    demand: "common/src/sample.ts#fetchBytes", reason: "Read the selected host endpoint."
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
    put("platform-mojo/src/io.ts", "export function read(): void {}");
    put("platform-rust/src/other.ts", "export function available(): void {}");
    assert.equal(checkDemand(root, ["platform-mojo"]).supplied, 2);
    put("platform-rust/src/other.ts", 'import type { Owner } from "common:stream"; export function take(): void {}');
    assert.throws(() => checkDemand(root), /cannot depend on common/);
    put("platform-rust/src/other.ts", "export function available(): void {}");
    put("node-native/src/crypto/native.ts", request);
    put("globals-native/src/crypto.ts", request);
    put("globals-native/src/intl/dates.ts", request);
    put("node-native/src/intl/icu.ts", request);
    assert.equal(checkDemand(root).supplied, 2);
    put("node-native/src/intl.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/intl.ts", "");
    put("node-native/src/crypto-extra.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/crypto-extra.ts", "");
    put("node-native/src/sample.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/sample.ts", "");
}

consumerCases();
methodCases();
boundaryCases();
console.log(checkDemand(resolve(import.meta.dirname, "../.."), process.argv.slice(2)));
