import { projectOf, readCases } from "../cases/read.mjs";

const values = new URL("../cases/values.mjs", import.meta.url).href;

function client(calls) {
    return `import { readFileSync } from "node:fs";
import { called } from ${JSON.stringify(values)};
const { entries } = JSON.parse(readFileSync("out/manifest.json", "utf8")), functions = {};
for (const { name, module } of entries) functions[name] = (await import("./out/" + module))[name];
for (const row of ${JSON.stringify(calls)}) console.log(JSON.stringify(called(functions[row.call], row.with ?? [])));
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
