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

function graphCases() {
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
    put("platform-mojo/src/io.ts", 'import { take as get } from "host:io";' +
        "function helper(): void { get(); } export function read(): void { helper(); }");
    assert.deepEqual(checkDemand(root).pending, ["host/io#take"]);
    put("host/src/io.ts", "export function take(): void {}");
    assert.equal(checkDemand(root, ["platform-mojo"]).reached, 3);
    put("host/src/io.ts", 'import type { Owner } from "common:stream"; export function take(): void {}');
    assert.throws(() => checkDemand(root), /cannot depend on common/);
    put("host/src/io.ts", "export function take(): void {}");
    put("node-native/src/crypto/native.ts", request);
    put("globals-native/src/crypto.ts", request);
    put("globals-native/src/intl/dates.ts", request);
    assert.equal(checkDemand(root).reached, 3);
    put("node-native/src/intl.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/intl.ts", "");
    put("node-native/src/crypto-extra.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/crypto-extra.ts", "");
    put("node-native/src/sample.ts", request);
    assert.throws(() => checkDemand(root), /imports platform directly/);
    put("node-native/src/sample.ts", "");
    put("host/src/unused.ts", "function a(): void { b(); } function b(): void { a(); }");
    assert.throws(() => checkDemand(root), /Unused supplier host\/unused#a/);
}

consumerCases();
graphCases();
console.log(checkDemand(resolve(import.meta.dirname, "../.."), process.argv.slice(2)));
