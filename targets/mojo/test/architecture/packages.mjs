import { readdir } from "node:fs/promises";
import { join } from "node:path";

export function packageRoot(name, entries) {
    const manifest = entries.includes("package.json");
    const source = entries.includes("src");
    if (source && !manifest && name === "libs/common") return { name, manifest };
    if (manifest !== source) throw new Error(name + " is missing " + (source ? "package.json" : "src"));
    return manifest ? { name, manifest } : null;
}

export async function packagePaths(base) {
    const roots = [];
    for (const name of ["globals-mojo", "node-mojo"]) {
        const root = packageRoot(name, await readdir(join(base, name)));
        if (!root) throw new Error("Missing package " + name);
        roots.push(root);
    }
    for (const entry of await readdir(join(base, "libs"), { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const name = "libs/" + entry.name;
        const root = packageRoot(name, await readdir(join(base, name)));
        if (root) roots.push(root);
    }
    return roots;
}
