import { spawn } from "node:child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const limit = 60_000;

// Runs Node in a folder. `status` is null if a signal ended the process, which the time limit does too.
function node(folder, words, environment = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, words, {
            cwd: folder,
            timeout: limit,
            killSignal: "SIGKILL",
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, ...environment },
        });
        const texts = { output: "", error: "" };
        for (const [stream, name] of [
            [child.stdout, "output"],
            [child.stderr, "error"],
        ]) {
            stream.setEncoding("utf8").on("data", text => {
                texts[name] += text;
            });
        }
        child.once("error", reject);
        child.once("close", status => resolve({ status, ...texts }));
    });
}

// The line that names an error. The other lines have paths and positions of the output.
const named = text => text.match(/^\S*Error\b.*$/m)?.[0] ?? null;

async function store(folder, files) {
    for (const [name, content] of files) {
        const path = join(folder, name);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, content.base64 === undefined ? content : Buffer.from(content.base64, "base64"));
    }
}

// The size of an output, without its list of entries.
export async function measured(folder) {
    let files = 0,
        bytes = 0;
    for (const name of await readdir(folder, { recursive: true })) {
        const info = await stat(join(folder, name));
        if (!info.isFile() || name === "manifest.json") {
            continue;
        }
        files += 1;
        bytes += info.size;
    }
    return { files, bytes };
}

// Runs the output in `folder/out` with the files of the project beside it.
export async function runAll(folder, { files, runs }) {
    if (runs.length === 0) {
        return [];
    }
    const manifest = JSON.parse(await readFile(join(folder, "out/manifest.json"), "utf8"));
    const entries = manifest.exports;
    if (!Array.isArray(entries)) {
        throw new Error("Missing exports in output");
    }
    const resolved = Object.entries(files).map(([name, content]) => [
        name,
        typeof content === "string" && entries.length > 0
            ? content.replaceAll("./out/@entry", "./out/" + entries[0].module)
            : content,
    ]);
    // Without a package.json here Node reads the one of a folder around it.
    await store(folder, [["package.json", '{"type":"module","private":true}'], ...resolved]);
    const rows = [];
    for (const { arguments: words, environment } of runs) {
        const { status, output, error } = await node(folder, words, environment);
        rows.push({ status, output, error: named(error) });
    }
    return rows;
}
