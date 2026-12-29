// Source assembly only. Keep the JS bootstrap and C# catalog at the same logical paths.
import { readdir, readFile, realpath } from "node:fs/promises";
import { join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const compilerImports = ["lang:defaults", "lang:classes", "lang:capabilities", "common:prelude"];
export const root = fileURLToPath(new URL("..", import.meta.url));
export function dependency(name, folder) {
    const siblings = process.env.TSONIC_WORKSPACE;
    return siblings ? resolve(siblings, folder) : join(root, "node_modules/@tsonic", name);
}
export const host = await realpath(process.env.TSONIC_HOST ?? dependency("host", "compilers/shared"));
const { portable } = await import(pathToFileURL(join(host, "bootstrap/project.mjs")));
const { targetSources, selfBuildSources } = await import(pathToFileURL(join(host, "bootstrap/target-sources.mjs")));

function placed(path, bytes) {
    return bytes
        .toString()
        .replace(/ from "(\.\.\/)+reader\//g, prefix => prefix.replace("reader/", "libraries/"))
        .replace(/^import .* from "tsonic\/core";\n/m, "")
        .replace(/ from "@([a-z0-9/-]+)";/g, (_, name) => {
            const to = name.startsWith("command/") ? name : "frontend/" + name;
            const relative = posix.relative(posix.dirname(path), to);
            return ' from "' + (relative.startsWith(".") ? relative : "./" + relative) + '";';
        });
}

// LLD 6 §2. Only the shared frontend interprets the declaration.
function declaration(path, bytes, module) {
    if (module.source !== path || module.text !== Buffer.from(bytes).toString("utf8")) {
        throw new Error("Inconsistent inline declaration " + path);
    }
}

export async function commandPackage(native) {
    const sources = new Map(),
        links = new Set();
    function add(path, data) {
        if (sources.has(path)) {
            throw new Error("Duplicate command source " + path);
        }
        sources.set(path, path.endsWith(".ts") ? placed(path, data) : data);
    }
    async function platform(path, file) {
        add(path, await readFile(join(root, "host", file)));
    }

    const shared = native ? await selfBuildSources("utf16") : new Map();
    for (const [path, text] of shared) {
        add(path, text);
    }
    if (native) {
        await platform("frontend/platform/bitcast.ts", "bitcast.ts");
    }
    const { files, spec } = await portable();
    const modules = new Map(spec.modules.map(row => [row.source, row]));
    if (modules.size !== spec.modules.length) {
        throw new Error("Duplicate portable declaration");
    }
    for (const { path, bytes } of files) {
        const dest = "frontend/" + path;
        const module = modules.get(path);
        if (module) {
            declaration(path, bytes, module);
            modules.delete(path);
        }
        if (shared.has(dest)) {
            continue;
        }
        if (native && module) {
            await platform(dest, posix.basename(path));
        } else {
            add(dest, bytes);
            if (module) {
                links.add(dest);
            }
        }
    }
    if (modules.size) {
        throw new Error("Missing portable source " + modules.keys().next().value);
    }
    await targetSources(
        root,
        (path, bytes, external) => {
            if (external != null) {
                declaration(path, bytes, external);
            }
            const dest = "backend/" + path;
            if (shared.has(dest)) {
                return;
            }
            add(dest, bytes);
            if (external != null) {
                links.add(dest);
            }
        },
        () => {},
    );
    for (const [folder, base] of [
        ["command", join(host, "../../cli/command/src")],
        ["backend/command", join(root, "command")],
        ["backend/libraries", join(root, "reader")],
    ]) {
        for (const name of (await readdir(base, { recursive: true })).sort()) {
            if (folder === "backend/libraries" && name.startsWith("inspection/")) {
                continue;
            }
            const path = posix.join(folder, name);
            if (native && folder === "backend/libraries") {
                if (["bytes.ts", "tool.ts", "packages/assets.ts"].includes(name)) {
                    await platform(path, "backend/" + posix.basename(name));
                    continue;
                }
            }
            const ending = native ? ".cs" : ".mjs";
            if (!name.endsWith(".ts") && !name.endsWith(ending)) {
                continue;
            }
            add(path, await readFile(join(base, name)));
        }
    }
    return { sources, links };
}
