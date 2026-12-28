import { coded } from "../events/transport.mjs";
import { statRecord, entryRecord } from "./from-node.mjs";
import {
    appendFileSync,
    chmodSync,
    cpSync,
    globSync,
    lstatSync,
    lutimesSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    statfsSync,
    statSync,
    utimesSync,
    writeFileSync
} from "fs";

export function readBytesNative(path) { return readFileSync(path); }
export function writeBytesNative(path, data) { return writeFileSync(path, data); }
export function appendBytesNative(path, data) { return appendFileSync(path, data); }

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
    return statRecord(found);
}

export function readdirNamesNative(path, recursive) {
    return readdirSync(path, { recursive: recursive });
}

export function readdirEntriesNative(path, recursive) {
    const entries = readdirSync(path, { withFileTypes: true, recursive: recursive });
    return entries.map(entryRecord);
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

export function chmodNative(path, mode) {
    chmodSync(path, mode);
}

export function utimesNative(path, follow, atimeSeconds, mtimeSeconds) {
    if (follow) {
        utimesSync(path, atimeSeconds, mtimeSeconds);
    } else {
        lutimesSync(path, atimeSeconds, mtimeSeconds);
    }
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
