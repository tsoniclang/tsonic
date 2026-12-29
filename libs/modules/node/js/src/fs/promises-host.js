import { reportError } from "../events/kept.mjs";
import { coded } from "../events/transport.mjs";

import {
    cp as nodeCp,
    glob as nodeGlob,
    lstat as nodeLstat,
    mkdir as nodeMkdir,
    opendir as nodeOpendir,
    readFile,
    readdir,
    statfs as nodeStatfs,
} from "fs/promises";

export async function readTextNative(path, encoding) {
    try {
        return await readFile(path, encoding);
    } catch (error) {
        throw coded(error);
    }
}

export async function mkdirNative(path, recursive) {
    if (!recursive) {
        await nodeMkdir(path);
        return null;
    }
    const created = await nodeMkdir(path, { recursive: true });
    return created === undefined ? null : created;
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
        ffree: String(found.ffree),
    };
}

export async function lstatNative(path, throwIfNoEntry) {
    try {
        return await nodeLstat(path);
    } catch (error) {
        if (!throwIfNoEntry && error.code === "ENOENT") {
            return null;
        }
        throw error;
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
    constructor(iterator) {
        this.iterator = iterator;
    }

    async next() {
        if (!this.iterator) {
            return null;
        }
        const item = await this.iterator.next();
        if (!item.done) {
            return item.value;
        }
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
    for await (const entry of directory) {
        yield entry;
    }
}

export function globEntries(pattern, cwd, exclude = null) {
    return new Cursor(nodeGlob(pattern, { cwd: cwd ?? undefined, exclude: exclude ?? undefined }));
}

export function directoryRecords(path, recursive) {
    return readdir(path, { recursive, withFileTypes: true });
}
