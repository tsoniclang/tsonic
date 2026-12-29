import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadCompiler } from "../load-compiler.mjs";

import { compile } from "./compiler-project.mjs";

const api = await loadCompiler(resolve("dist/compiler"));
const combined = process.argv[5] === "--target";
if (process.argv.length !== (combined ? 6 : 5)) {
    throw new Error("Usage: node build/compiler/build-frontend.mjs INPUT RUNTIME NEW_OUTPUT [--target]");
}
const directory = resolve(process.argv[3]);
const evidence = JSON.parse(await readFile(resolve(directory, "evidence.json"), "utf8"));
await compile(api, resolve(process.argv[2]), combined, { directory, evidence }, resolve(process.argv[4]));
