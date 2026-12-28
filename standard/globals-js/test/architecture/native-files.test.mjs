import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const read = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const library = read("package.json");
const lock = read("package-lock.json");
assert.deepEqual(library.files, ["src", "tsonic.json"]);
assert.deepEqual(Object.keys(lock.packages), [""], "Unexpected dependency in package-lock.json");

for (const manifest of [library, lock, lock.packages[""]]) {
    for (const key of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies",
        "bundledDependencies", "bundleDependencies"]) {
        assert.equal(Object.keys(manifest[key] ?? {}).length, 0, "Unexpected " + key);
    }
}

for (const entry of readdirSync(resolve(root, "src"), { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    assert(entry.isFile() && /\.(?:ts|mjs|rules\.json)$/.test(entry.name), "Unexpected file " + entry.name);
}
