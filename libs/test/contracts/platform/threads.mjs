import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { configuration } from "../../../../tools/bridge/scripts/configuration.mjs";
import { bindings } from "../../../service/build/selection.mjs";

const root = resolve(process.argv[2], "src");
const writer = resolve(process.argv[3]);
const api = await import(pathToFileURL(join(writer, "dist/index.js")));
const json = file => JSON.parse(readFileSync(file, "utf8"));
const producer = json(new URL("../../../service/producer/package.json", import.meta.url));
const { symbols } = configuration({
    identity: producer.name,
    version: producer.version,
    prefix: "service",
    instance: "project",
    systems: ["linux"],
    consumers: ["csharp", "mojo"],
    provider: "service:",
    consumerPackage: "@tsonic/service",
});

function compare() {
    const remaining = new Map(
        Object.entries(bindings.threads).map(([key, thread]) => [symbols.entry(key.split(".")), thread]),
    );
    const restricted = new Set();
    for (const file of readdirSync(join(root, "wire"))) {
        if (!file.endsWith(".ts")) {
            continue;
        }
        const text = readFileSync(join(root, "wire", file), "utf8");
        // bits.ts declares portable conversions implemented by the two targets.
        // Only the wire entries carry foreign symbols.
        if (file === "bits.ts") {
            assert.doesNotMatch(text, /\bforeign\s*:/);
            continue;
        }
        const entry = /^attr\(native\(\{.*?thread: "(any|program)", foreign: \{ archive: "library", symbol: "(\w+)"/gm;
        const markers = [...text.matchAll(entry)];
        assert.equal(markers.length, [...text.matchAll(/^export declare function /gm)].length, file);
        for (const [, thread, symbol] of markers) {
            if ([symbols.release, symbols.take, symbols.finish].includes(symbol)) {
                assert.equal(thread, "any");
                continue;
            }
            assert(remaining.has(symbol), symbol);
            assert.equal(thread, remaining.get(symbol), symbol);
            remaining.delete(symbol);
            if (thread === "program") {
                restricted.add(symbol);
            }
        }
    }
    assert.deepEqual([...remaining], []);
    // Compare the complete set. A prerequisite of the driver such as
    // channelPair would otherwise prevent even a plain worker from starting.
    const expected = [
        "process.changeDirectory",
        "process.finishProgram",
        "process.setNumber",
        "process.setSupplementary",
        "process.initializeGroups",
        "process.replaceMask",
        "process.native.terminalState",
        "process.native.updateRawMode",
        "process.native.retireTerminal",
    ];
    assert.deepEqual(restricted, new Set(expected.map(key => symbols.entry(key.split(".")))));
    assert.equal(Object.keys(bindings.threads).filter(key => key.startsWith("bridge.options.")).length, 10);
}

function check(call, expected) {
    const project = api.createProject(false);
    api.limitSource(project, 100, 2000000, 300000, 100);
    api.limitAnalysis(project, 2000, 4000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    const diagnostics = new URL("../../../platform/csharp/src/diagnostics.ts", import.meta.url);
    api.nativeEnding(project, ".cs");
    api.addModule(project, "platform", "diagnostics.ts", readFileSync(diagnostics));
    api.mapModule(project, "platform", "./native/Diagnostics.cs", "native", "Diagnostics.cs");
    api.mapModule(project, "service", "platform:diagnostics", "platform", "diagnostics.ts");
    for (const module of readdirSync(root, { recursive: true })) {
        if (!module.endsWith(".ts") || /\.(?:csharp|mojo)\.ts$/.test(module)) {
            continue;
        }
        const text = readFileSync(join(root, module), "utf8");
        api.addModule(project, "service", module, Buffer.from(text));
        if (
            [
                "fs/watch.ts",
                "transfer.ts",
                "system/context.ts",
                "child_process/system.ts",
                "process/native.ts",
                "worker_threads/native.ts",
            ].includes(module)
        ) {
            api.addRoot(project, "service", module);
        }
    }
    const client = `import { changeDirectory, processNumber, fileMask, replaceMask } from "service:process";
class Work { @drop end(this: mut<Work>): void { ${call} } }
function send<T extends Send>(value: owned<T>): T { return move(value); }
export function main(): void { const job = send<Work>(new Work()); }`;
    api.addModule(project, "app", "main.ts", Buffer.from(client));
    api.mapModule(project, "app", "service:process", "service", "process.ts");
    api.addRoot(project, "app", "main.ts");
    const result = api.checkSource(project);
    const detail = JSON.stringify(result.diagnostics.length ? [...result.diagnostics] : (result.issue ?? result.limit));
    assert.deepEqual(
        [...result.diagnostics].map(row => row.code),
        expected,
        detail,
    );
    assert.equal(result.program === null, expected.length !== 0, detail);
}

compare();
check("processNumber(false); fileMask();", []);
check("replaceMask(0o022);", ["SEND01"]);
check('changeDirectory(".");', ["SEND01"]);
