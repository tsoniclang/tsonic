import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compile, sandbox } from "./project.mjs";

// A package that is a module with one file, or one with its own files. `manifest` is what its package.json has besides the name.
function filesOf({ types, code, manifest, files }) {
    if (files !== undefined) {
        return { manifest, files };
    }
    return {
        manifest: { type: "module", exports: { types: "./index.d.ts", default: "./index.js" } },
        files: { "index.d.ts": types, "index.js": code },
    };
}

// A project with the types of Node and with packages: { name: { types, code } } or { name: { manifest, files } }.
export function project(packages = {}, dependencies) {
    const cwd = sandbox({}, dependencies);
    mkdirSync(join(cwd, "node_modules"));
    cpSync(new URL("../reader/node-types/", import.meta.url), join(cwd, "node-types"), { recursive: true });
    for (const [name, row] of Object.entries(packages)) {
        const { manifest, files } = filesOf(row),
            at = join(cwd, "node_modules", name);
        for (const [path, text] of Object.entries({
            "package.json": JSON.stringify({ name, version: "1.0.0", ...manifest }),
            ...files,
        })) {
            mkdirSync(dirname(join(at, path)), { recursive: true });
            writeFileSync(join(at, path), text);
        }
    }
    return cwd;
}

export function built(packages, source, names, options) {
    const cwd = project(packages, options?.dependencies);
    writeFileSync(join(cwd, "main.ts"), source);
    return compile({}, { cwd, names, ...options });
}
