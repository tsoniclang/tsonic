import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const directory = process.argv[2];
if (!directory) {
    throw new Error("Pass the output directory of the syntax library");
}
const url = pathToFileURL(resolve(directory, "manifest.json"));
const { exports } = JSON.parse(await readFile(url, "utf8"));

async function load(name) {
    const entry = exports.find(item => item.name === name);
    const library = await import(new URL(entry.module, url));
    return library[name];
}

const heading = await load("heading");
const within = await load("within");
const label = heading();
assert.equal(label, "C:\\notes\\today.txt\n😀");
assert.deepEqual(
    [-1, 0, 9, 10].map(x => within(x)),
    [false, true, true, false],
);
console.log(label);
