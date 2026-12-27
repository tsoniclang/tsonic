// Reuse the data shipped with the shared compiler. No dependency on the SDK's Unicode version.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const host = process.env.TSONIC_HOST
    ? pathToFileURL(resolve(process.env.TSONIC_HOST) + "/")
    : new URL("../", import.meta.resolve("@tsonic/host/build"));
const source = await readFile(new URL("src/evaluate/operations/letter-rows.ts", host), "utf8");
if (!source.includes("Unicode 17.0")) throw new Error("Update the Unicode version in the C# design first");

function table(name, shape) {
    const match = source.match(new RegExp(`export const ${name}: string = "([0-9a-z+\\\\-]+)";`));
    if (!match) throw new Error("Missing shared row " + name);
    const rows = match[1], values = [];
    let at = 0;
    while (at < rows.length) {
        for (const size of shape) {
            const text = rows.slice(at, at + size);
            const value = Number.parseInt(text, 36);
            if (text.length !== size || !Number.isInteger(value)) throw new Error("Invalid shared row " + name);
            values.push(value);
            at += size;
        }
    }
    const lines = [];
    for (let i = 0; i < values.length; i += 20) lines.push("        " + values.slice(i, i + 20).join(", ") + ",");
    return `    internal static ReadOnlySpan<int> ${name[0].toUpperCase() + name.slice(1)} => [\n${lines.join("\n")}\n    ];`;
}

const groups = [
    table("upperRows", [4, 2, 1, 5]), table("lowerRows", [4, 2, 1, 5]),
    table("upperGroups", [4, 4, 4, 4]), table("lowerGroups", [4, 4, 4, 4]),
    table("casedRows", [4, 2]), table("ignoredRows", [4, 2]),
];
const generated = `// Unicode 17.0 from the shared compiler, written by scripts/unicode.mjs.
using System;

namespace Tsonic.Generated;

internal static class Unicode
{
${groups.join("\n\n")}
}
`;
const target = new URL("../src/runtime/text/Unicode.cs", import.meta.url);
if (process.argv.includes("--check")) {
    if (await readFile(target, "utf8") !== generated) throw new Error("Run node scripts/unicode.mjs");
} else await writeFile(target, generated);
