import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { digest } from "./archive.mjs";

// A successor must carry the reviewed platform library, never the modules
// implementing the compiler which built it.
export async function runtime(archive) {
    const approved = JSON.parse(await readFile(new URL("runtime.json", import.meta.url), "utf8"));
    const closure = digest(JSON.stringify(approved));
    const directory = await mkdtemp(join(archive, "..", "node-"));
    await mkdir(join(directory, "platform"));
    const files = new Map();
    for (const [path, hash] of Object.entries(approved.files)) {
        const source = path === "platform.mjs" ? new URL("node.mjs", import.meta.url) : join(archive, path);
        const bytes = await readFile(source);
        if (digest(bytes) !== hash) {
            throw Error("Unexpected provider bytes " + path);
        }
        await writeFile(join(directory, path), bytes, { flag: "wx" });
        files.set(path, bytes);
    }
    const platform = await importPlatform(directory);
    const artifact = "sha256:" + approved.files["platform.mjs"];
    const dependencyClosure = "sha256:" + closure;
    const witness = [process.version, process.platform, process.arch, dependencyClosure].join("/");
    return { files, artifact, dependencyClosure, witness, platform, contracts: approved.contracts };
}

export async function importPlatform(directory) {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", 'import "./platform.mjs";'], {
        cwd: directory,
        env: {},
        encoding: "utf8",
        timeout: 15000,
    });
    if (child.error || child.status !== 0 || child.stdout || child.stderr) {
        throw child.error ?? Error("Platform import failed " + child.stderr + child.stdout);
    }
    return import(pathToFileURL(join(directory, "platform.mjs")));
}
