import { cp, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { before } from "node:test";

const directory = ".temp/bodies/" + process.pid;
let number = 0;

before(async () => {
    await mkdir(directory + "/runtime", { recursive: true });
    await cp("dist/runtime", directory + "/runtime", { recursive: true, filter: path => !path.endsWith(".ts") });
    await writeFile(directory + "/package.json", '{ "type": "module" }');
});

// The functions of the program as a module, its text and its path. `files` are the modules of its functions without a body.
export async function run(program, files = {}) {
    for (const [name, content] of Object.entries(files)) await writeFile(directory + "/" + name, content);
    const text = program.print(), path = resolve(directory, "case" + (number += 1) + ".js");
    await writeFile(path, text);
    return { text, path, api: await import(path) };
}

// The same numbers in every run.
export function* random(seed) { for (let state = seed >>> 0; ;) { state = Math.imul(state ^ state >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; yield (state ^ state >>> 13) >>> 0; } }
