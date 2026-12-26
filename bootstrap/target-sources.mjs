import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const declared = [["concat", ["a: string", "b: string"]], ["decimal", ["value: uint32"]],
    ["binaryDigits", ["high: uint32", "low: uint32", "single: boolean"]], ["integerDigits", ["high: uint32", "low: uint32", "signed: boolean"]]];

export function formats(seed = false) {
    const header = seed ? 'import type { uint32 } from "tsonic/core";\n' : "";
    const text = declared.map(([name, inputs]) => "export declare function " + name + "(" + inputs.join(", ") + "): string;\n").join("");
    const rules = Object.fromEntries(declared.map(([name, inputs]) => [name,
        { fails: true, reenters: false, thread: "any", requires: "nothing", inputs: inputs.map(() => ({ escapes: "no" })) }]));
    return { source: "src/platform/format.ts", text: header + text, rules };
}

// The specifiers refer to the frontend, whose paths omit the leading src/.
export async function targetSources(root, add, map, external = formats()) {
    const folder = root instanceof URL ? fileURLToPath(root) : root;
    const files = await readdir(join(folder, "src"), { recursive: true });
    const paths = files.filter(path => path.endsWith(".ts")).map(path => "src/" + path.split(sep).join("/"));
    if (paths.includes(external.source)) throw Error("Duplicate format declaration " + external.source);
    const imported = new Set();
    for (const path of [...paths, external.source].sort()) {
        const own = path === external.source;
        const bytes = own ? Buffer.from(external.text) : await readFile(join(folder, path));
        add(path, bytes, own ? external : null);
        for (const [, name] of bytes.toString().matchAll(/ from "@([a-z0-9/-]+)";$/gm)) imported.add(name);
    }
    for (const name of [...imported].sort()) map("@" + name, name + ".ts");
}

// The released API locates an operation by its start in the selected declaration text.
export function targetInputs(root, seed = true) {
    const { source, text, rules } = formats(seed);
    const input = { normalWrite: "None", failureWrite: "None", retained: false, callback: "Never", condition: "None", obligation: null };
    const operations = [...text.matchAll(/^export declare function (\w+)/gm)].map(({ index, 1: name }) => ({
        start: index, parameters: rules[name].inputs.map(() => input), failure: "MayFail", affinity: "Independent", reentrant: false, obligation: null,
    }));
    const format = { source, text, operations, revision: "javascript-format-1" };
    return { extend: (add, map) => targetSources(root, add, map, format), contracts: [format] };
}
