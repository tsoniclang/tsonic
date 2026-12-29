import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "../../..");
const compiler = process.env.TSONIC_ROOT ?? resolve(root, "../compilers/shared");
const api = await import(pathToFileURL(resolve(compiler, "dist/index.js")));
const project = api.createProject(true);
api.limitSource(project, 10, 500000, 100000, 100);
api.limitAnalysis(project, 512, 12000000, 100);
api.limitEvaluation(project, 3500000, 500, 64000000);
for (const file of ["path/parts.ts", "path/lexical.ts", "util/labels.ts", "buffer/encoding.ts"]) {
    api.addModule(project, "app", file, readFileSync(resolve(root, "node-native/src", file)));
}
api.addModule(project, "app", "entry.ts", readFileSync(resolve(import.meta.dirname, "paths-and-labels.ts")));
api.addRoot(project, "app", "entry.ts");
const result = api.checkSource(project);
assert(result.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics.slice(0, 3)));
