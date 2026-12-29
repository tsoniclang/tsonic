import { readdir } from "node:fs/promises";
import { join } from "node:path";

export function packageRoot(name, entries) {
    const manifest = entries.includes("package.json");
    const source = entries.includes("src");
    if (source && !manifest && name === "libs/common") {
        return { name, manifest };
    }
    if (manifest !== source) {
        throw new Error(name + " is missing " + (source ? "package.json" : "src"));
    }
    return manifest ? { name, manifest } : null;
}

export async function packagePaths(base) {
    const roots = [];
    async function visit(directory) {
        for (const entry of await readdir(join(base, directory), { withFileTypes: true })) {
            if (!entry.isDirectory()) {
                continue;
            }
            const name = directory + "/" + entry.name;
            if (
                ["libs/modules", "libs/modules/js", "libs/modules/node", "libs/platform", "libs/packages"].includes(
                    name,
                )
            ) {
                await visit(name);
                continue;
            }
            const root = packageRoot(name, await readdir(join(base, name)));
            if (root) {
                roots.push(root);
            }
        }
    }
    await visit("libs");
    for (const name of ["libs/modules/node/native", "libs/modules/js/native"]) {
        if (!roots.some(row => row.name === name)) {
            throw new Error("Missing package " + name);
        }
    }
    return roots;
}
