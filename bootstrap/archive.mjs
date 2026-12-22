import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { packageFiles } from "./tar.mjs";

export const pin = Object.freeze(JSON.parse(await readFile(new URL("lock.json", import.meta.url), "utf8")));
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");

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
    if (!path) throw Error("TSONIC_BOOTSTRAP must name a local npm tarball");
    const info = await stat(path);
    if (!info.isFile() || info.size !== pin.archiveBytes) throw Error("Invalid npm tarball size");
    return readFile(path);
}

function compilerFiles(bytes, providers) {
    const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
    if (integrity !== pin.integrity) throw Error("Unrecognized bootstrap tarball");
    const tar = gunzipSync(bytes, {maxOutputLength:pin.tarBytes});
    if (tar.length !== pin.tarBytes) throw Error("Wrong npm tar length");
    const files = packageFiles(tar, pin.modules, providers);
    const metadata = JSON.parse(files.get("package/package.json"));
    if (metadata.name !== pin.package || metadata.version !== pin.version) throw Error("Wrong npm package");
    const prefix = "package/dist/compiler/";
    const contents = files.get(prefix + "manifest.json");
    const manifest = JSON.parse(contents);
    if (digest(contents) !== pin.manifest || manifest.entries.length !== pin.entries ||
        manifest.bindings.some(binding => binding.evidence.dependencyClosure !== "sha256:" + pin.providers)) {
        throw Error("Wrong compiler entry manifest");
    }
    return [...files].filter(([name]) => name.startsWith(prefix))
        .map(([name, data]) => [name.slice(prefix.length), data]);
}

export async function unpack(parent, path = process.env.TSONIC_BOOTSTRAP) {
    for (const field of ["version", "arch", "platform"]) {
        if (process[field] !== pin[field === "version" ? "node" : field]) throw Error("Unsupported bootstrap host " + field);
    }
    const bytes = path === undefined ? await download() : await local(path);
    const runtime = JSON.parse(await readFile(new URL("runtime.json", import.meta.url), "utf8"));
    const files = compilerFiles(bytes, Object.keys(runtime.files));
    await mkdir(parent, {recursive:true});
    const root = await mkdtemp(join(parent, "compiler-"));
    await mkdir(join(root, "platform"));
    for (const [file, contents] of files) await writeFile(join(root, file), contents, {flag:"wx"});
    return root;
}
