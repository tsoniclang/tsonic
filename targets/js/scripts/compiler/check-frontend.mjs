// Rebuild through emitted entries alone. Never load a seed package here.
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadCompiler } from "../load-compiler.mjs";
import { compile } from "./compiler-project.mjs";

const combined = process.argv[4] === "--target";
const rebuild = combined && process.argv.length === 6;
if (!rebuild && process.argv.length !== (combined ? 5 : 4)) {
    throw new Error("Usage: node scripts/compiler/check-frontend.mjs INPUT EMITTED [--target [NEW_OUTPUT]]");
}
const directory = resolve(process.argv[3]);
let runtime;
if (rebuild) {
    const { identity, platformFiles, verifyImport } = await import("../platform/files.mjs");
    const spec = JSON.parse(await readFile(join(process.argv[2], "project.json"), "utf8"));
    const reviewed = identity(spec.modules);
    await platformFiles(directory);
    runtime = { directory, evidence: await verifyImport(directory, reviewed) };
}
const api = await loadCompiler(directory);
await compile(api, resolve(process.argv[2]), combined, runtime, process.argv[5]);
