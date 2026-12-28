// Source assembly only. Keep the JS bootstrap and C# catalog at the same logical paths.
import { readdir, readFile } from "node:fs/promises";
import { join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = fileURLToPath(new URL("..", import.meta.url));
export function dependency(name, folder) {
    const siblings = process.env.TSONIC_WORKSPACE;
    return siblings ? resolve(siblings, folder) : join(root, "node_modules/@tsonic", name);
}
export const host = process.env.TSONIC_HOST ? resolve(process.env.TSONIC_HOST) : dependency("host", "tsonic");
const { portable } = await import(pathToFileURL(join(host, "bootstrap/project.mjs")));
const { targetSources, selfBuildSources } = await import(pathToFileURL(join(host, "bootstrap/target-sources.mjs")));

function placed(path, bytes) {
    return bytes.toString().replace(/^import .* from "tsonic\/core";\n/m, "")
        .replace(/ from "@([a-z0-9/-]+)";/g, (_, name) => {
            const to = name.startsWith("command/") ? name : "frontend/" + name;
            const relative = posix.relative(posix.dirname(path), to);
            return ' from "' + (relative.startsWith(".") ? relative : "./" + relative) + '";';
        });
}

export async function commandPackage(native) {
    const sources = new Map(), links = new Map();
    function add(path, data) {
        if (sources.has(path)) throw new Error("Duplicate command source " + path);
        sources.set(path, path.endsWith(".ts") ? placed(path, data) : data);
    }
    function declaration(path, bytes, rules) {
        add(path, bytes);
        if (!rules) return;
        const stem = path.slice(0,-3);
        add(stem + ".rules.json", JSON.stringify(rules));
        links.set(stem, [...new Set(Object.keys(rules).map(key => key.split(".")[0]))]);
    }
    async function platform(path, file) {
        add(path, await readFile(join(root, "platform", file)));
    }

    const shared = native ? await selfBuildSources("utf16") : new Map();
    for (const [path, text] of shared) add(path, text);
    if (native) await platform("frontend/platform/bitcast.ts", "bitcast.ts");
    const { files, spec } = await portable();
    const modules = new Map(spec.modules.map(row => [row.source, row.rules]));
    for (const { path, bytes } of files) {
        const dest = "frontend/" + path;
        if (shared.has(dest)) continue;
        if (native && modules.has(path)) await platform(dest, posix.basename(path));
        else declaration(dest, bytes, modules.get(path));
    }
    const target = [];
    await targetSources(root, (path, bytes, external) => target.push([path, bytes, external?.rules]), () => {});
    for (const [path, bytes, rules] of target) {
        const dest = "backend/" + path;
        if (!shared.has(dest)) declaration(dest, bytes, rules);
    }
    for (const folder of ["command","backend/command","backend/libraries"]) {
        const base = folder === "command" ? join(host, folder) : join(root, folder.slice(8));
        for (const name of (await readdir(base,{recursive:true})).sort()) {
            const path = posix.join(folder, name);
            if (native && folder === "backend/libraries") {
                if (["bytes.ts","tool.ts","packages/assets.ts"].includes(name)) {
                    await platform(path, "backend/" + posix.basename(name));
                    continue;
                }
                if (name.endsWith(".rules.json")) continue;
            }
            const ending = native ? ".cs" : ".mjs";
            if (!name.endsWith(".ts") && !name.endsWith(".rules.json") && !name.endsWith(ending)) continue;
            add(path, await readFile(join(base,name)));
        }
    }
    return { sources, links };
}
