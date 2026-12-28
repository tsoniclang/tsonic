import { readdir } from "node:fs/promises";
import { join } from "node:path";

export function packageRoot(name, entries) {
    const manifest = entries.includes("package.json");
    const source = entries.includes("src");
    if (manifest !== source) throw new Error(name + " is missing " + (source ? "package.json" : "src"));
    return manifest;
}

export async function packagePaths(base) {
    const names = ["globals-mojo", "node-mojo"];
    for (const name of names) {
        if (!packageRoot(name, await readdir(join(base, name)))) throw new Error("Missing package " + name);
    }
    for (const entry of await readdir(join(base, "libs"), { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const name = "libs/" + entry.name;
        if (packageRoot(name, await readdir(join(base, name)))) names.push(name);
    }
    return names;
}
