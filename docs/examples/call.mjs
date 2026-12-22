import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the output directory of the tick library");
const url = pathToFileURL(resolve(directory, "manifest.json"));
const manifest = JSON.parse(await readFile(url, "utf8"));
const tick = manifest.entries.find(entry => entry.name === "tick");
if (!tick || tick.parameters.length !== 1 || tick.parameters[0] !== "Direct" || tick.result !== "Direct") {
    throw new Error("Expected the tick library with a direct pixel argument and direct result");
}

const library = await import(new URL(tick.module, url));
const pixel = { red: 41 };
const result = library[tick.name](pixel);
console.log({ result, red: pixel.red });
