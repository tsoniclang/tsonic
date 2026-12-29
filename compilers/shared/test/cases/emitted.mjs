// The output of a backend for one case.
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { called } from "./values.mjs";

// A new folder. It stays below .temp of the repository that runs the cases.
export async function caseFolder() {
    await mkdir(".temp", { recursive: true });
    return await mkdtemp(resolve(".temp/case-"));
}

// Runs the calls in their order with the exported functions of an output.
export async function callAll({ failed, folder, exports, outcome = value => value }, calls) {
    if (failed !== undefined) {
        return { failed };
    }
    const functions = new Map();
    for (const { name, module } of exports) {
        functions.set(name, (await import(pathToFileURL(join(folder, module))))[name]);
    }
    const results = [];
    for (const row of calls) {
        results.push(await called(functions.get(row.call), row.with ?? [], outcome));
    }
    return { calls: results };
}
