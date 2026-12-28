import { reportError } from "../events/kept.mjs";
import { coded } from "../events/transport.mjs";
import { statRecord, entryRecord } from "./from-node.mjs";
import {
    appendFile,
    chmod as nodeChmod,
    cp as nodeCp,
    glob as nodeGlob,
    lstat as nodeLstat,
    lutimes as nodeLutimes,
    mkdir as nodeMkdir,
    opendir as nodeOpendir,
    readFile,
    readdir as nodeReaddir,
    statfs as nodeStatfs,
    utimes as nodeUtimes,
    writeFile
} from "fs/promises";

export function readBytesNative(path) { return readFile(path); }
export function writeBytesNative(path, data) { return writeFile(path, data); }
export function appendBytesNative(path, data) { return appendFile(path, data); }

export async function readTextNative(path, encoding) {
    try { return await readFile(path, encoding); }
    catch (error) { throw coded(error); }
}

export async function mkdirNative(path, recursive) {
    if (!recursive) {
        await nodeMkdir(path);
        return null;
    }
    const created = await nodeMkdir(path, { recursive: true });
    return created === undefined ? null : created;
}

export async function readdirNamesNative(path, recursive) {
    if (recursive) {
        return await nodeReaddir(path, { recursive: true });
    }
    return await nodeReaddir(path);
}

export async function readdirEntriesNative(path, recursive) {
    const entries = await nodeReaddir(
        path,
        recursive ? { withFileTypes: true, recursive: true } : { withFileTypes: true }
    );
    const result = [];
    for (const entry of entries) {
        result.push(entryRecord(entry));
    }
    return result;
}

export async function statfsNative(path) {
    const found = await nodeStatfs(path, { bigint: true });
    return {
        type: String(found.type),
        bsize: String(found.bsize),
        blocks: String(found.blocks),
        bfree: String(found.bfree),
        bavail: String(found.bavail),
        files: String(found.files),
        ffree: String(found.ffree)
    };
}

export async function lstatNative(path, throwIfNoEntry) {
    try {
        return statRecord(await nodeLstat(path));
    } catch (error) {
        if (!throwIfNoEntry && error.code === "ENOENT") return null;
        throw error;
    }
}

export async function chmodNative(path, mode) {
    await nodeChmod(path, mode);
}

export async function utimesNative(path, follow, atimeSeconds, mtimeSeconds) {
    if (follow) {
        await nodeUtimes(path, atimeSeconds, mtimeSeconds);
    } else {
        await nodeLutimes(path, atimeSeconds, mtimeSeconds);
    }
}

export async function cpNative(from, to, settings) {
    try {
        await nodeCp(from, to, settings);
    } catch (error) {
        throw coded(error);
    }
}

class Cursor {
    constructor(iterator) { this.iterator = iterator; }

    async next() {
        if (!this.iterator) return null;
        const item = await this.iterator.next();
        if (!item.done) return item.value;
        this.iterator = null;
        return null;
    }

    close() {
        const iterator = this.iterator;
        this.iterator = null;
        iterator?.return?.().catch(reportError);
    }
}

export function directoryEntries(path) {
    return new Cursor(readDirectory(path));
}

async function* readDirectory(path) {
    const directory = await nodeOpendir(path);
    for await (const entry of directory) yield entryRecord(entry);
}

export function globEntries(pattern, cwd, exclude = null) {
    return new Cursor(nodeGlob(pattern, { cwd: cwd ?? undefined, exclude: exclude ?? undefined }));
}
