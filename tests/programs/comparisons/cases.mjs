import { projectOf } from "../../../compilers/shared/test/cases/read.mjs";
import { requests } from "../../../compilers/shared/test/cases/comparison/judge.mjs";

const emitted = new URL("../../../compilers/shared/test/cases/emitted.mjs", import.meta.url).href;

function client(calls) {
    return `import { readFileSync } from "node:fs";
import { callAll } from ${JSON.stringify(emitted)};
const manifest = JSON.parse(readFileSync("out/manifest.json", "utf8"));
const outcome = value => typeof value?.take !== "function" ? value
    : new Promise((resolve, reject) => value.take(({ ok, value: result }) => ok ? resolve(result) : reject(result)));
const results = await callAll({ folder: "out", exports: manifest.exports, outcome }, ${JSON.stringify(requests(calls))});
for (const answer of results.calls) console.log(JSON.stringify(answer));
`;
}

// Every case is a project. Its calls are one run, and the functions that they name are exported. Without calls a library
// exports what its root does.
export function caseProject(content) {
    const project = projectOf(content),
        calls = content.calls ?? [];
    const names =
        calls.length > 0
            ? [...new Set(calls.map(row => row.call))]
            : project.library
              ? { roots: project.roots.slice(0, 1) }
              : [];
    return {
        ...project,
        exports: names,
        worker: false,
        providers: [],
        files: calls.length === 0 ? {} : { "calls.mjs": client(calls) },
        runs: calls.length === 0 ? [] : [{ arguments: ["calls.mjs"] }],
    };
}
