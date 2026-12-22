import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";

// Include exact paths and lengths. Stale files, renamed files and symlinks
// all invalidate the build before npm creates a tarball.
export async function fingerprint(directories) {
    const hash = createHash("sha256");
    for (const root of directories) {
        const entries = await readdir(root, {recursive:true, withFileTypes:true});
        const files = [];
        for (const entry of entries) {
            if (entry.isDirectory()) continue;
            if (!entry.isFile()) throw Error("Unexpected build input " + entry.name);
            const path = relative(root, join(entry.parentPath, entry.name));
            if (path !== "build.json") files.push(path);
        }
        for (const path of files.sort()) {
            const bytes = await readFile(join(root, path));
            hash.update(JSON.stringify([path,bytes.length])).update(bytes);
        }
    }
    return hash.digest("hex");
}

export async function receipt(output, roots) {
    return JSON.stringify({
        sources: await fingerprint(roots),
        distribution: await fingerprint([output])
    }, null, 2) + "\n";
}

export async function verify(roots) {
    if (await readFile("dist/build.json", "utf8") !== await receipt("dist", roots)) {
        throw Error("Compiler inputs or outputs changed. Rebuild before packing.");
    }
}
