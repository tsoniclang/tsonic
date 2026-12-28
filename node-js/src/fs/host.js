import { coded } from "../events/transport.mjs";

import {
    cpSync,
    globSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    statfsSync,
    statSync
} from "fs";

export function readTextNative(path, encoding) {
    try { return readFileSync(path, encoding); }
    catch (error) { throw coded(error); }
}

export function statNative(path, follow, throwIfNoEntry) {
    const options = { throwIfNoEntry: throwIfNoEntry };
    const found = follow ? statSync(path, options) : lstatSync(path, options);
    if (found === undefined) {
        return null;
    }
    return found;
}

export function statfsNative(path) {
    const found = statfsSync(path, { bigint: true });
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

export function globOptionsNative(pattern, cwd, exclude = null) {
    return globSync(pattern, { cwd: cwd ?? undefined, exclude: exclude ?? undefined });
}

export function cpNative(from, to, settings) {
    try {
        cpSync(from, to, settings);
    } catch (error) {
        throw coded(error);
    }
}

export function mkdirNative(path, recursive) {
    const created = recursive ? mkdirSync(path, { recursive: true }) : (mkdirSync(path), undefined);
    return created === undefined ? null : created;
}

export function directoryRecords(path, recursive) {
    return readdirSync(path, { recursive, withFileTypes: true });
}
