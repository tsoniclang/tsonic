import { inlineDeclarations } from "./statements.mjs";
import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const declared = [
    ["concat", ["a: string", "b: string"]],
    ["decimal", ["value: uint32"]],
    ["binaryDigits", ["high: uint32", "low: uint32", "single: boolean"]],
    ["integerDigits", ["high: uint32", "low: uint32", "signed: boolean"]],
];

function formatContract(seed) {
    const input = {
        normalWrite: "None",
        failureWrite: "None",
        retained: false,
        callback: "Never",
        condition: "None",
        obligation: null,
    };
    let text = seed ? 'import type { uint32 } from "tsonic/core";\n' : "";
    const operations = [];
    for (const [name, inputs] of declared) {
        operations.push({
            start: text.length,
            parameters: inputs.map(() => input),
            failure: "MayFail",
            affinity: "Independent",
            reentrant: false,
            obligation: null,
        });
        text += "export declare function " + name + "(" + inputs.join(", ") + "): string;\n";
    }
    return { source: "src/platform/format.ts", text, operations, revision: "javascript-format-1" };
}

export function formats(seed = false) {
    const contract = formatContract(seed);
    return seed ? { source: contract.source, text: contract.text } : inlineDeclarations(contract);
}

// Package sources compiled by the current compiler, independent of the output target.
export async function selfBuildSources(encoding) {
    if (encoding !== "utf8" && encoding !== "utf16") {
        throw Error("Unknown compiler text encoding " + encoding);
    }
    const sources = new Map();
    const text = name => readFile(new URL("../src/platform/self/" + name + ".ts", import.meta.url), "utf8");
    sources.set("frontend/platform/list.ts", await text("list"));
    sources.set("frontend/platform/strings.ts", await text("strings"));
    sources.set("frontend/platform/units.ts", await text(encoding === "utf8" ? "units8" : "units16"));
    sources.set("frontend/platform/ieee.ts", await text("ieee"));
    sources.set("frontend/platform/wide.ts", await text("wide"));
    sources.set("backend/src/platform/format.ts", await text("format"));
    return sources;
}

// The specifiers refer to the frontend, whose paths omit the leading src/.
export async function targetSources(root, add, map, external = formats()) {
    const folder = root instanceof URL ? fileURLToPath(root) : root;
    const files = await readdir(join(folder, "src"), { recursive: true });
    const paths = files.filter(path => path.endsWith(".ts")).map(path => "src/" + path.split(sep).join("/"));
    if (paths.includes(external.source)) {
        throw Error("Duplicate format declaration " + external.source);
    }
    const imported = new Set();
    for (const path of [...paths, external.source].sort()) {
        const own = path === external.source;
        const bytes = own ? Buffer.from(external.text) : await readFile(join(folder, path));
        add(path, bytes, own ? external : null);
        for (const [, name] of bytes.toString().matchAll(/ from "@([a-z0-9/-]+)";$/gm)) {
            imported.add(name);
        }
    }
    for (const name of [...imported].sort()) {
        map("@" + name, name + ".ts");
    }
}

// The released API locates an operation by its start in the selected declaration text.
export function targetInputs(root, seed = true) {
    const format = formatContract(seed);
    if (!seed) {
        format.text = inlineDeclarations(format).text;
        for (const [i, [name]] of declared.entries()) {
            format.operations[i].start = format.text.indexOf("export declare function " + name + "(");
        }
    }
    return { extend: (add, map) => targetSources(root, add, map, format), contracts: [format] };
}
