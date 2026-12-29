import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { formats } from "@tsonic/host/build";

const approved = JSON.parse(await readFile(new URL("../../runtime/node.json", import.meta.url), "utf8"));

export function digest(value) {
    return createHash("sha256").update(value).digest("hex");
}

export async function platformFiles(directory) {
    const files = new Map();
    for (const [name, id] of Object.entries(approved.files)) {
        const path = join(directory, name);
        const contents = await readFile(path);
        if (digest(contents) !== id) {
            throw new Error("Unreviewed Node runtime file " + name);
        }
        files.set(name, contents);
    }
    return files;
}

export function identity(modules) {
    if (digest(JSON.stringify([...modules, formats()])) !== approved.contracts) {
        throw new Error("Unreviewed platform contract");
    }
    return {
        artifact: "sha256:" + approved.files["platform.mjs"],
        dependencyClosure: "sha256:" + digest(JSON.stringify(approved)),
    };
}

export async function verifyImport(directory, reviewed) {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", 'import "./platform.mjs";'], {
        cwd: directory,
        env: {},
        encoding: "utf8",
        timeout: 15000,
    });
    if (child.error || child.status !== 0 || child.stderr || child.stdout) {
        throw child.error ?? new Error("Node platform import failed " + child.stderr + child.stdout);
    }
    const api = await import(pathToFileURL(join(directory, "platform.mjs")));
    const symbols = Object.fromEntries(
        Object.entries(api).map(([name, operation]) => {
            if (typeof operation !== "function") {
                throw new Error("Non-callable platform symbol " + name);
            }
            return [name, operation.length];
        }),
    );
    return {
        ...reviewed,
        profile: "Node",
        node: process.version,
        arch: process.arch,
        platform: process.platform,
        importOnlyRun: [process.version, process.platform, process.arch, reviewed.dependencyClosure].join("/"),
        inert: true,
        symbols,
    };
}
