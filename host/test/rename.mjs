import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { supply } from "../../test/contracts/platform/rename.mjs";

const root = resolve(import.meta.dirname, "../..");
const compiler = process.env.TSONIC_ROOT ?? resolve(root, "../tsonic");
const api = await import(pathToFileURL(resolve(compiler, "dist/index.js")));
const json = file => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const host = json("host/package.json");
const rust = json("platform-rust/package.json");
assert.equal(host.private, true);
assert.deepEqual(host.dependencies, { [rust.name]: rust.version });
assert.deepEqual(json("host/tsonic.json"), { name: "host:", targets: ["rust"] });

const project = api.createProject(false);
api.limitSource(project, 10, 500000, 100000, 100);
api.limitAnalysis(project, 512, 12000000, 100);
api.limitEvaluation(project, 10000, 100, 1000000);
api.addModule(project, "host", "fs.ts", readFileSync(resolve(root, "host/src/fs.ts")));
api.addRoot(project, "host", "fs.ts");
supply(project, "rust", "host");
const checked = api.checkSource(project);
assert(checked.program, JSON.stringify(checked.issue ?? checked.limit ?? checked.diagnostics.slice(0, 3)));
const entries = api.programEntries(checked.program);
assert.deepEqual(entries.map(entry => entry.name), ["rename"]);
console.log("host:fs checked with the Rust provider and the shared reader fixture");
