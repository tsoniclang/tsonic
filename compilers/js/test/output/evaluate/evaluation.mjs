import { compileClient } from "@tsonic/host/build";
import { accepted, collect, emitted, prepared } from "../../../build/project.mjs";
import { target } from "../../../build/target.mjs";
import { store } from "../../support/build.mjs";

export function compiler() {
    return compileClient("test/output/evaluate/session.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
        hostRoots: ["src/index.ts"],
    });
}

export async function compareWith(client, text) {
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), autoImport: ["lang:all"] };
    const program = accepted(client, await collect(client, false, [root], {}));
    const choices = client.createChoices(),
        entries = client.programEntries(program.program);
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
    return { api: await import(path), path, expected, time };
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
