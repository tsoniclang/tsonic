import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function loadCompiler(directory) {
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
    const api = Object.create(null);
    for (const { module, name, parameters, result } of manifest.entries) {
        if (!/^module[0-9]+\.mjs$/.test(module) || result !== "Direct" || parameters.some(p => p !== "Direct")) {
            throw new Error("Unexpected compiler entry convention " + name);
        }
        const unit = await import(pathToFileURL(join(directory, module)));
        if (Object.hasOwn(api, name) || typeof unit[name] !== "function") {
            throw new Error("Invalid compiler export " + name);
        }
        api[name] = unit[name];
    }
    return api;
}
