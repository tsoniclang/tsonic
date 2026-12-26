import { readdir, readFile } from "node:fs/promises";
import { sep } from "node:path";

const root = new URL("../src/", import.meta.url);
const declared = [["concat", ["a: string", "b: string"]], ["decimal", ["value: uint32"]],
    ["binaryDigits", ["high: uint32", "low: uint32", "single: boolean"]], ["integerDigits", ["high: uint32", "low: uint32", "signed: boolean"]]];

// The module with the functions on text that have no body: { source, text, rules }.
export function formats() {
    const text = declared.map(([name, inputs]) => "export declare function " + name + "(" + inputs.join(", ") + "): string;\n").join("");
    const rules = Object.fromEntries(declared.map(([name, inputs]) => [name,
        { fails: true, reenters: false, thread: "any", requires: "nothing", inputs: inputs.map(() => ({ escapes: "no" })) }]));
    return { source: "src/platform/format.ts", text: 'import type { uint32 } from "tsonic/core";\n' + text, rules };
}

// Every file of `src` as a module of this repository. `add` gets the path, the bytes and { text, rules } or null, and `map`
// gets each specifier `@folder/name` with the file of the frontend.
export async function targetSources(add, map) {
    const external = formats();
    const files = (await readdir(root, { recursive: true })).filter(path => path.endsWith(".ts")).map(path => "src/" + path.split(sep).join("/"));
    const imported = new Set();
    for (const path of [...files, external.source].sort()) {
        const own = path === external.source;
        const bytes = own ? Buffer.from(external.text) : await readFile(new URL("../" + path, import.meta.url));
        add(path, bytes, own ? external : null);
        for (const [, name] of bytes.toString().matchAll(/ from "@([a-z0-9/-]+)";$/gm)) imported.add(name);
    }
    for (const name of [...imported].sort()) map("@" + name, name + ".ts");
}
