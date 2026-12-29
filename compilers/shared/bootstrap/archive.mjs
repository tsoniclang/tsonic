import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rmdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { packageFiles } from "./tar.mjs";

export const pin = JSON.parse(await readFile(new URL("lock.json", import.meta.url), "utf8"));
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
// Where the download of npm is kept. Each build and each process of the tests needs it.
export const kept = fileURLToPath(new URL("../.temp/bootstrap/" + basename(pin.url), import.meta.url));

async function download() {
    const result = await fetch(pin.url, { signal: AbortSignal.timeout(60000) }).catch(error => {
        throw Error(`The download of ${pin.url} failed. TSONIC_BOOTSTRAP can name a copy of this file.`, {
            cause: error,
        });
    });
    if (!result.ok || !result.body) {
        throw Error("Bootstrap download failed with HTTP " + result.status);
    }
    const bytes = Buffer.alloc(pin.archiveBytes);
    let offset = 0;
    for await (const chunk of result.body) {
        if (chunk.length > bytes.length - offset) {
            throw Error("Oversized bootstrap download");
        }
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    if (offset !== bytes.length) {
        throw Error("Incomplete bootstrap download");
    }
    return bytes;
}

async function local(path) {
    if (!path) {
        throw Error("TSONIC_BOOTSTRAP must name a local npm tarball");
    }
    const info = await stat(path);
    if (!info.isFile() || info.size !== pin.archiveBytes) {
        throw Error("Invalid npm tarball size");
    }
    return readFile(path);
}

function compilerFiles(bytes) {
    const integrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
    if (integrity !== pin.integrity) {
        throw Error("Unrecognized bootstrap tarball");
    }
    const tar = gunzipSync(bytes, { maxOutputLength: pin.tarBytes });
    if (tar.length !== pin.tarBytes) {
        throw Error("Wrong npm tar length");
    }
    const files = packageFiles(tar, pin.modules, pin.files);
    const metadata = JSON.parse(files.get("package/package.json"));
    if (metadata.name !== pin.package || metadata.version !== pin.version) {
        throw Error("Wrong npm package");
    }
    const prefix = "package/dist/compiler/";
    const contents = files.get(prefix + "manifest.json");
    const manifest = JSON.parse(contents);
    if (
        digest(contents) !== pin.manifest ||
        manifest.entries.length !== pin.entries ||
        manifest.bindings.some(binding => binding.evidence.dependencyClosure !== "sha256:" + pin.providers)
    ) {
        throw Error("Wrong compiler entry manifest");
    }
    return [...files]
        .filter(([name]) => name.startsWith(prefix))
        .map(([name, data]) => [name.slice(prefix.length), data]);
}

// Gives a file its name when it is complete, because several processes can do this at once.
async function keep(file, bytes) {
    await mkdir(dirname(file), { recursive: true });
    const folder = await mkdtemp(join(dirname(file), "new-")),
        complete = join(folder, basename(file));
    await writeFile(complete, bytes);
    await rename(complete, file);
    await rmdir(folder);
}

export async function unpack(parent, path = process.env.TSONIC_BOOTSTRAP, copy = kept) {
    for (const field of ["version", "arch", "platform"]) {
        if (process[field] !== pin[field === "version" ? "node" : field]) {
            throw Error("Unsupported bootstrap host " + field);
        }
    }
    const fresh = path === undefined && !existsSync(copy);
    const bytes = fresh ? await download() : await local(path ?? copy);
    const files = compilerFiles(bytes);
    if (fresh) {
        await keep(copy, bytes);
    }
    await mkdir(parent, { recursive: true });
    const root = await mkdtemp(join(parent, "compiler-"));
    await mkdir(join(root, "platform"));
    for (const [file, contents] of files) {
        await writeFile(join(root, file), contents, { flag: "wx" });
    }
    return root;
}
