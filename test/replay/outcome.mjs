import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { diagnostics, dimension, named, node } from "./command.mjs";

const failed = error => ({ result: "failed", error });

async function manifest(folder) {
    try {
        return JSON.parse(await readFile(join(folder, "out/manifest.json"), "utf8"));
    } catch {
        return null;
    }
}

// The names of the output modules are free. They are numbered here in the order in which the entries name them.
function numbered(written) {
    const names = [...new Set(written.exports.map(entry => entry.module))];
    return { ...written, exports: written.exports.map(entry => {
        const stem = "module" + names.indexOf(entry.module);
        const row = { ...entry, module: stem + ".mjs" };
        if (entry.types === entry.module.replace(/\.mjs$/, ".d.ts")) row.types = stem + ".d.ts";
        return row;
    }) };
}

async function store(folder, files) {
    for (const [name, content] of Object.entries(files)) {
        await writeFile(join(folder, name), typeof content === "string" ? content : Buffer.from(content.base64, "base64"));
    }
}

// The scripts that import the module of the first entry, with its name in this output.
function resolved(files, entries) {
    const scripts = Object.entries(files).filter(([, content]) => typeof content === "string" && content.includes("./out/@entry"));
    return Object.fromEntries(scripts.map(([name, content]) => [name, content.replaceAll("./out/@entry", "./out/" + entries[0].module)]));
}

// What the compiler with this command does with a case. The folder must not exist.
export async function outcome({ arguments: words, files, runs }, command, folder) {
    await mkdir(folder, { recursive: true });
    // Without this file Node reads the package.json of a folder around it.
    await writeFile(join(folder, "package.json"), '{"type":"module","private":true}');
    await store(folder, files);
    const { status, error } = await node(folder, [command, ...words], {}, 60_000);
    if (status === 1) {
        const limit = dimension(error), rows = diagnostics(error);
        if (limit !== null) return { result: "limited", dimension: limit };
        return rows === null ? failed(named(error) ?? error.trim()) : { result: "refused", diagnostics: rows };
    }
    if (status !== 0) return failed(status === null ? "ended by a signal or the time limit" : "status " + status);
    const written = await manifest(folder);
    if (written === null) return failed("no manifest");
    await store(folder, resolved(files, written.exports));
    const rows = [];
    for (const { arguments: script, environment } of runs) {
        const run = await node(folder, script, environment);
        if (run.status === null) return failed("client ended by a signal or the time limit");
        rows.push({ status: run.status, output: run.output, error: named(run.error) });
    }
    return { result: "accepted", manifest: numbered(written), runs: rows };
}
