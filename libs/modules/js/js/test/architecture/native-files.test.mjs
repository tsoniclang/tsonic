import { checkDependencies } from "../../../../../test/architecture/js-dependencies.mjs";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const read = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const library = read("package.json");
const lock = read("package-lock.json");
assert.deepEqual(library.files, ["src", "tsonic.json"]);
if (existsSync(resolve(root, "node-types"))) {
    assert.deepEqual(readdirSync(resolve(root, "node-types")), []);
}
checkDependencies(library, lock);

for (const entry of readdirSync(resolve(root, "src"), { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) {
        continue;
    }
    assert(entry.isFile() && /\.(?:ts|js|mjs)$/.test(entry.name), "Unexpected file " + entry.name);
}
