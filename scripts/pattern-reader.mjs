import { readFile, writeFile } from "node:fs/promises";
import { join as at, posix } from "node:path";
import { join } from "./join.mjs";
import { accepted, collect, compilerImports, emitted, prepared, providers, position } from "./project.mjs";

// `readFlags` gives the flags or a mistake, which code outside cannot tell apart.
const mistakes = { path: "patterns/mistakes.ts", bytes: Buffer.from(`import { is } from "../platform/core.js";
import { readFlags } from "./flags.js";
import { PatternMistake } from "./pattern.js";

export function readMistake(text: string): PatternMistake | null {
    const flags = readFlags(text);
    return is<PatternMistake>(flags) ? flags : null;
}
`) };
const wanted = [["patterns/reader.ts", "readPattern"], [mistakes.path, "readMistake"]];

// The files of the frontend that these ones import, and themselves.
function closure(files, first) {
    const known = new Map(files.map(row => [row.path, row])), found = new Set(first);
    for (const path of found) {
        for (const [, specifier] of known.get(path).bytes.toString().matchAll(/ from "(\.[^"]+)\.js";$/gm)) found.add(posix.join(posix.dirname(path), specifier) + ".ts");
    }
    return [...found].map(path => known.get(path));
}

async function program(api, { files, spec }) {
    const named = new Map(spec.modules.map(row => [row.source, row]));
    const roots = closure([...files, mistakes], wanted.map(([path]) => path)).map(({ path, bytes }) => ({
        instance: spec.packageInstance, module: path, bytes, autoImport: compilerImports, named: named.get(path) ?? null,
    }));
    return accepted(api, await collect(api, false, roots, {}));
}

// Writes `runtime/reader.mjs` into the folder of a compiler, compiled by this compiler: the reader of patterns, which a
// program with `new RegExp` needs. `frontend` is what `portable` of the shared build gives.
export async function patternReader(api, directory, frontend) {
    const checked = await program(api, frontend), choices = api.createChoices(), options = api.createOptions(false);
    const roots = wanted.map(([path]) => position(api, checked, frontend.spec.packageInstance, path));
    for (const [entry, { root, name }] of api.programEntries(checked).entries()) {
        if (roots.some((row, index) => row === root && wanted[index][1] === name)) api.selectEntry(choices, entry);
    }
    const request = prepared(api, checked, choices);
    for (const { id, name } of providers(api, request)) api.linkFunction(options, id, "native", "./platform.mjs", "named", name);
    const project = emitted(api, request, options), files = new Map(project.files.map(row => [row.path, row.text]));
    const read = path => files.get(path) ?? readFile(at(directory, path.startsWith("runtime/") ? "" : "compiler", path), "utf8");
    const exported = project.exports.map(row => [row.module, [row.name]]);
    await writeFile(at(directory, "runtime", "reader.mjs"), await join(exported, read), { flag: "wx" });
}
