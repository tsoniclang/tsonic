// Package assembly runs in Node. Consumers of the compiler import only
// static ESM exports, with no dependency on this module or its filesystem.
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { receipt } from "./integrity.mjs";
import { compile } from "./compiler.mjs";
import { compilerEntries } from "./load.mjs";

export { formats, selfBuildSources, targetInputs, targetSources } from "./target-sources.mjs";
export { state } from "./statements.mjs";
export { importPlatform } from "./runtime.mjs";
export { compilerEntries, loadCompiler } from "./load.mjs";
export { verify } from "./integrity.mjs";
export { compile } from "./compiler.mjs";
export { buildClient, compileClient } from "./client.mjs";
export { check, frontend, describe, portable } from "./project.mjs";

async function index(staging, entries, target) {
    let types = await readFile(new URL("host.d.ts", import.meta.url), "utf8");
    if (target) {
        types += "\n" + (await readFile(target, "utf8"));
    }
    const known = new Map();
    for (const [, name, parameters] of types.matchAll(/^export function (\w+)\(([^)]*)\)/gm)) {
        if (known.has(name)) {
            throw Error("Duplicate declaration " + name);
        }
        known.set(name, parameters ? parameters.split(",").length : 0);
    }
    const lines = [];
    for (const { module, name, parameters } of compilerEntries(entries)) {
        if (known.get(name) !== parameters.length) {
            throw Error("Unexpected compiler entry " + name);
        }
        known.delete(name);
        lines.push("export { " + name + ' } from "./compiler/' + module + '";');
    }
    if (known.size) {
        throw Error("Missing compiler entries " + [...known.keys()]);
    }
    await writeFile(join(staging, "index.js"), lines.join("\n") + "\n");
    await writeFile(join(staging, "index.d.ts"), types);
}

export async function build(options = {}) {
    const temp = resolve(".temp");
    await mkdir(temp, { recursive: true });
    const parent = await mkdtemp(join(temp, "build-"));
    const staging = join(parent, "next");
    await mkdir(staging);
    const entries = await compile(join(staging, "compiler"), parent, options);
    await index(staging, entries, options.types);
    if (options.assemble) {
        await options.assemble(staging);
    }
    const roots = options.roots ?? ["src", "bootstrap"];
    await writeFile(join(staging, "build.json"), await receipt(staging, roots));
    const destination = resolve("dist");
    const previous = join(parent, "previous");
    if (existsSync(destination)) {
        await rename(destination, previous);
    }
    try {
        await rename(staging, destination);
    } catch (error) {
        if (existsSync(previous)) {
            await rename(previous, destination);
        }
        throw error;
    }
}
