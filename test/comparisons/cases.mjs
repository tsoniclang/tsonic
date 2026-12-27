import { projectOf, readCases } from "../cases/read.mjs";
import { requests } from "../cases/comparison/judge.mjs";
import { faults } from "../cases/released.mjs";

const emitted = new URL("../cases/emitted.mjs", import.meta.url).href;

function client(calls) {
    return `import { readFileSync } from "node:fs";
// 0.2.0 has the name of a failure where the language has a text now.
const faults = ${JSON.stringify(faults)};
import { callAll } from ${JSON.stringify(emitted)};
// The same client runs against both versions. The runner checks the key for that compiler.
const manifest = JSON.parse(readFileSync("out/manifest.json", "utf8"));
const outcome = value => typeof value?.take !== "function" ? value
    : new Promise((resolve, reject) => value.take(({ ok, value: result }) => ok ? resolve(result) : reject(result)));
const results = await callAll({ folder: "out", exports: manifest.exports ?? manifest.entries, outcome }, ${JSON.stringify(requests(calls))});
for (const answer of results.calls) {
    const oldFault = manifest.exports === undefined && Object.hasOwn(faults, answer.throws);
    console.log(JSON.stringify(oldFault ? { throws: faults[answer.throws] } : answer));
}
`;
}

// Every case is a project. Its calls are one run, and the functions that they name are exported. Without calls a library
// exports what its root does.
export function caseProject(content) {
    const project = projectOf(content), calls = content.calls ?? [];
    const names = calls.length > 0 ? [...new Set(calls.map(row => row.call))] : project.library ? { roots: project.roots.slice(0, 1) } : [];
    return {
        ...project, exports: names, worker: false, providers: [],
        files: calls.length === 0 ? {} : { "calls.mjs": client(calls) }, runs: calls.length === 0 ? [] : [{ arguments: ["calls.mjs"] }],
    };
}

export async function cases() {
    return new Map((await readCases()).map(({ name, content }) => ["cases/" + name, () => caseProject(content)]));
}
