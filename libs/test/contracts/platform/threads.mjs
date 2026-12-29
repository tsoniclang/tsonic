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
        const markers = [...text.matchAll(/^attr\(native\((\{.*\})\)(?:, \{|\);)$/gm)];
        assert.equal(markers.length, [...text.matchAll(/^export declare function /gm)].length, file);
        for (const [, facts] of markers) {
            const rule = JSON.parse(facts);
            const symbol = rule.foreign?.symbol;
            if (!symbol || [symbols.release, symbols.take, symbols.finish].includes(symbol)) {
                assert.equal(rule.thread, "any");
                continue;
            }
            assert(remaining.has(symbol), symbol);
            assert.equal(rule.thread, remaining.get(symbol), symbol);
            remaining.delete(symbol);
            if (rule.thread === "program") {
                restricted.add(symbol);
            }
        }
    }
    assert.deepEqual([...remaining], []);
    for (const key of [
        "process.changeDirectory",
        "bridge.rights.channelPair",
        "bridge.rights.receiveHandles",
        "worker_threads.native.channelPair",
        "worker_threads.native.receiveHandles",
        "worker_threads.native.sendHandles",
        "bridge.rights.sendHandles",
        "bridge.transfer.adoptParent",
        "system.context.adoptParent",
        "process.native.terminalState",
        "process.native.updateRawMode",
        "process.native.retireTerminal",
        "process.fileMask",
        "process.signalSource",
        "bridge.signal.signalSource",
        "process.releaseSignal",
    ]) {
        assert(restricted.has(symbols.entry(key.split("."))), key);
    }
    const options = Object.keys(bindings.threads).filter(key => key.startsWith("bridge.options."));
    assert.equal(options.length, 10);
    for (const key of options) {
        assert(restricted.has(symbols.entry(key.split("."))), key);
    }
}

function check(call, expected) {
    const project = api.createProject(false);
    api.limitSource(project, 100, 2000000, 300000, 100);
    api.limitAnalysis(project, 2000, 4000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    for (const module of readdirSync(root, { recursive: true })) {
        if (!module.endsWith(".ts")) {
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
    const client = `import { Sendable } from "lang:capabilities";
import { changeDirectory, processNumber } from "service:process";
class Work { run(): void { ${call} } }
function dispatch<T extends Sendable>(value: T): void {}
export function main(): void { dispatch(new Work()); }`;
    api.addModule(project, "app", "main.ts", Buffer.from(client));
    api.mapModule(project, "app", "service:process", "service", "process.ts");
    api.addRoot(project, "app", "main.ts");
    const result = api.checkSource(project);
    const detail = JSON.stringify(result.diagnostics[0] ?? result.issue ?? result.limit);
    assert.deepEqual(
        [...result.diagnostics].map(row => row.code),
        expected,
        detail,
    );
    assert.equal(result.program === null, expected.length !== 0, detail);
}

compare();
check("processNumber(false);", []);
check('changeDirectory(".");', ["SEND01"]);
