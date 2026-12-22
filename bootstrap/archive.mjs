// The archive contains UTF-8 files in bytewise path order. Its identity
// covers all contents and paths, independently of deflate implementation.
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

export const pin = JSON.parse(await readFile(new URL("lock.json", import.meta.url), "utf8"));
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function verify(rows) {
    if (!Array.isArray(rows) || rows.length !== pin.files) throw Error("Incomplete compiler archive");
    let previous = "";
    let size = 0;
    const index = createHash("sha256");
    for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 2) throw Error("Invalid compiler member");
        const [path, text] = row;
        if (typeof text !== "string" || typeof path !== "string" || path <= previous ||
            !/^(?:module[0-9]+\.mjs|manifest\.json|platform\.mjs|platform\/(?:[a-z]+\.js|package\.json))$/.test(path)) {
            throw Error("Invalid compiler path or order");
        }
        previous = path;
        size += Buffer.byteLength(text);
        index.update(digest(text) + "  " + path + "\n");
    }
    if (size !== pin.bytes || index.digest("hex") !== pin.index) throw Error("Compiler file digest mismatch");
    const text = rows[0][1];
    const manifest = JSON.parse(text);
    if (digest(text) !== pin.manifest || manifest.entries.length !== pin.entries ||
        manifest.bindings.some(binding => binding.evidence.dependencyClosure !== "sha256:" + pin.providers)) {
        throw Error("Wrong compiler entry manifest");
    }
}

export async function pack(directory, destination) {
    const files = await readdir(directory, { recursive: true, withFileTypes: true });
    const rows = [];
    for (const file of files) {
        if (file.isDirectory() && file.name === "platform") continue;
        if (!file.isFile()) throw Error("Unexpected compiler member " + file.name);
        const path = join(file.parentPath, file.name);
        const name = relative(directory, path);
        const bytes = await readFile(path);
        const text = bytes.toString("utf8");
        if (!Buffer.from(text).equals(bytes)) throw Error("Non-UTF8 compiler member " + name);
        rows.push([name, text]);
    }
    rows.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    verify(rows);
    await writeFile(destination, gzipSync(JSON.stringify(rows), {level:9}), { flag: "wx" });
}

async function download() {
    const result = await fetch(pin.url, {signal: AbortSignal.timeout(60000)});
    if (!result.ok || !result.body) throw Error("Bootstrap download failed with HTTP " + result.status);
    const bytes = Buffer.alloc(pin.archiveBytes);
    let offset = 0;
    for await (const chunk of result.body) {
        if (chunk.length > bytes.length - offset) throw Error("Oversized bootstrap download");
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    if (offset !== bytes.length) throw Error("Incomplete bootstrap download");
    return bytes;
}

async function local(path) {
    if (!path) throw Error("TSONIC_BOOTSTRAP must name a local compiler archive");
    const info = await stat(path);
    if (!info.isFile() || info.size > pin.archiveBytes) throw Error("Invalid compiler archive size");
    return readFile(path);
}

export async function unpack(parent, path = process.env.TSONIC_BOOTSTRAP) {
    for (const field of ["version", "arch", "platform"]) {
        if (process[field] !== pin[field === "version" ? "node" : field]) throw Error("Unsupported bootstrap host " + field);
    }
    const bytes = path === undefined ? await download() : await local(path);
    if (digest(bytes) !== pin.archive) throw Error("Unrecognized bootstrap archive");
    const rows = JSON.parse(gunzipSync(bytes, {maxOutputLength: pin.bytes * 2}).toString("utf8"));
    verify(rows);
    await mkdir(parent, {recursive:true});
    const root = await mkdtemp(join(parent, "compiler-"));
    await mkdir(join(root, "platform"));
    for (const [file, contents] of rows) await writeFile(join(root, file), contents, {flag:"wx"});
    return root;
}
