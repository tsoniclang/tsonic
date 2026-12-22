import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

function files(directory) {
    return readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative(directory, join(entry.parentPath, entry.name)).replaceAll(sep, "/"));
}

const expected = new Set();
for (const path of files("src")) {
    if (!path.endsWith(".ts")) continue;
    const base = path.slice(0, -3);
    expected.add(base + ".js");
    expected.add(base + ".d.ts");
}

const actual = new Set(files("dist"));
for (const [label, paths, other] of [["Missing", expected, actual], ["Unexpected", actual, expected]]) {
    for (const path of [...paths].sort()) {
        if (other.has(path)) continue;
        console.error(label + " package file dist/" + path);
        process.exitCode = 1;
    }
}
if (process.exitCode) console.error("Build from a clean checkout before packing.");
