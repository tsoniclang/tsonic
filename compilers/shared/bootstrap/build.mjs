// Package assembly runs in Node. Consumers of the compiler import only
// static ESM exports, with no dependency on this module or its filesystem.
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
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
export { compileClient } from "./client.mjs";
export { check, frontend, describe, portable } from "./project.mjs";

async function contract(target) {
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
    // These private projections cross the host boundary only through checked handles.
    const projections = new Map([
        ["parseFile", 2],
        ["inspectProject", 1],
        ["inspectionChecked", 2],
        ["inspectionMessage", 1],
        ["inspectionFiles", 1],
        ["inspectionText", 2],
        ["inspectionTokens", 2],
        ["inspectionNode", 2],
        ["inspectionNames", 1],
        ["inspectionDeclarations", 1],
        ["inspectionContexts", 2],
        ["inspectionType", 2],
        ["inspectionMemberType", 3],
    ]);
    known.set("createInspectionProject", 1);
    const exposed = [...known.keys()];
    for (const [name, arity] of projections) {
        known.set(name, arity);
    }
    const declarations = await readFile(new URL("inspection.d.ts", import.meta.url), "utf8");
    return { known, exposed, types: types + "\n" + declarations };
}

export async function frontendEntries() {
    return [...(await contract()).known.keys()];
}

function checkedEntries(entries, known, command) {
    const missing = new Map(known);
    const selected = compilerEntries(entries, command).filter(row => !command || row.name !== "main");
    for (const { name, parameters } of selected) {
        if (missing.get(name) !== parameters.length) {
            throw Error("Unexpected compiler entry " + name);
        }
        missing.delete(name);
    }
    if (missing.size) {
        throw Error("Missing compiler entries " + [...missing.keys()]);
    }
    return selected;
}

export async function build(options = {}) {
    const temp = resolve(".temp");
    await mkdir(temp, { recursive: true });
    const parent = await mkdtemp(join(temp, "build-"));
    const staging = join(parent, "next");
    await mkdir(staging);
    const entries = await compile(join(staging, "compiler"), parent, options);
    const { known, exposed, types } = await contract(options.types);
    const seed = checkedEntries(entries, known, false);
    const command = await options.assemble?.(staging);
    let source;
    if (command) {
        checkedEntries(command.entries, known, true);
        source = command.source;
    } else {
        const lines = seed.map(({ module, name }) => "export { " + name + ' } from "./compiler/' + module + '";');
        source = lines.join("\n") + "\n";
    }
    await writeFile(join(staging, "engine.js"), source);
    await writeFile(join(staging, "index.d.ts"), types);
    await copyFile(new URL("inspection.mjs", import.meta.url), join(staging, "inspection.js"));
    await writeFile(
        join(staging, "index.js"),
        "export { " + exposed.join(", ") + ' } from "./engine.js";\nexport * from "./inspection.js";\n',
    );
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
