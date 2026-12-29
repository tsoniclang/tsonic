import { once } from "node:events";
import { Worker, parentPort, workerData } from "node:worker_threads";
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildClient } from "@tsonic/host/build";
import { accepted, collect, emitted, prepared } from "../../../build/project.mjs";
import { target } from "../../../build/target.mjs";
import { store } from "../../support/build.mjs";

export async function compiler() {
    await mkdir(".temp", { recursive: true });
    const compiled = join(await mkdtemp(resolve(".temp/client-")), "output");
    const entries = await buildClient(["test/output/evaluate/session.ts", "src/index.ts"], compiled, {
        contracts: target.contracts,
        hostRoots: ["src/index.ts"],
    });
    return entries.map(({ name, module }) => [name, pathToFileURL(join(compiled, module)).href]);
}

async function compareWith(client, text) {
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), autoImport: ["lang:all"] };
    const program = accepted(client, await collect(client, false, [root], {}));
    const choices = client.createChoices(),
        entries = client.programEntries(program);
    for (const [i] of entries.entries()) {
        client.selectEntry(choices, i);
    }
    const request = prepared(client, program, choices);
    const start = performance.now();
    const expected = entries.map((_, index) => evaluate(client, request, index));
    const time = performance.now() - start;
    const project = emitted(client, request, client.createOptions(false));
    const locate = await store(project);
    const path = locate(project.exports[0].module);
    return { path, expected, time };
}

// Read number bits without calling the emitter or the target runtime.
function evaluate(client, request, index) {
    const answer = client.evaluateEntry(request, index);
    const { name, steps, fault } = answer;
    if (fault !== null) {
        return { name, steps, value: "escaped: " + fault };
    }
    const view = new DataView(new ArrayBuffer(8));
    function scalar(field, position = null) {
        const { word2: high, word3: low } = client.eventBits(answer, field, position);
        if (field === 4 || field === 6) {
            view.setUint32(0, high);
            view.setUint32(4, low);
            return field === 4 ? view.getBigUint64(0) : view.getFloat64(0);
        }
        return low | 0;
    }
    const events = i => Array.from({ length: scalar(i) }, (_, at) => scalar(i + 1, at));
    return { name, steps, value: [scalar(0), ...events(1), "longs", ...events(3), "floats", ...events(5)] };
}

function executed(action) {
    try {
        const { stop, counted, items, longCount, longs, floatCount, floats } = action();
        return [
            stop,
            ...items.slice(0, counted),
            "longs",
            ...longs.slice(0, longCount),
            "floats",
            ...floats.slice(0, floatCount),
        ];
    } catch (error) {
        if (error.category === undefined && error.message !== "raised") {
            throw error;
        }
        return "escaped: " + (error.category ?? "Throw");
    }
}

// Release the compiler state and the generated module graph together before the next seed.
export async function execute(entries, source) {
    const worker = new Worker(new URL(import.meta.url), { workerData: { entries, source } });
    let results;
    worker.once("message", values => {
        results = values;
    });
    const [status] = await once(worker, "exit");
    if (status !== 0 || !results || results.values.length !== results.expected.length) {
        throw new Error("Incomplete evaluation");
    }
    return results;
}

if (parentPort && workerData?.entries) {
    const client = {};
    for (const [name, url] of workerData.entries) {
        client[name] = (await import(url))[name];
    }
    const { path, expected, time } = await compareWith(client, workerData.source);
    const began = performance.now();
    const api = await import(path);
    const values = expected.map(({ name }) => executed(api[name]));
    parentPort.postMessage({ path, expected, time, values, elapsed: performance.now() - began });
}
