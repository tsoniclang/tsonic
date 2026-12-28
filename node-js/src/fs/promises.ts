import { int64From } from "common:numbers/exact";
import {
    HostCopySettings,
    HostEntryRecord_Object,
    HostStatFsRecord_Object,
    HostStatRecord_Object,
    appendBytesNative,
    directoryEntries,
    globEntries as jsGlobEntries,
    chmodNative as jsChmodNative,
    cpNative as jsCpNative,
    lstatNative as jsLstatNative,
    mkdirNative,
    readBytesNative,
    readTextNative,
    readdirEntriesNative as jsReaddirEntriesNative,
    readdirNamesNative,
    statfsNative as jsStatfsNative,
    utimesNative,
    writeBytesNative
} from "./promises-host.js";
import { toDirents, validateLength, validateMode } from "./from-node";
import { CopySettings, copySettings, validateTextEncoding, validateTime } from "./options";
import { RmOptions as NodeRmOptions } from "fs";
import {
    access as nodeAccess,
    appendFile as nodeAppendFile,
    chown as nodeChown,
    copyFile as nodeCopyFile,
    lchown as nodeLchown,
    link as nodeLink,
    lstat as nodeLstat,
    mkdir as nodeMkdir,
    mkdtemp as nodeMkdtemp,
    readdir as nodeReaddir,
    readlink as nodeReadlink,
    rename as nodeRename,
    rm as nodeRm,
    rmdir as nodeRmdir,
    stat as nodeStat,
    symlink as nodeSymlink,
    truncate as nodeTruncate,
    unlink as nodeUnlink,
    writeFile as nodeWriteFile
} from "fs/promises";
import {
    CopyOptions,
    Dirent,
    FileHandle,
    GlobOptions,
    MakeDirectoryOptions,
    OpenOptions,
    ReadDirectoryEntriesOptions,
    ReadDirectoryOptions,
    RmOptions,
    StatFs,
    StatOptions,
    Stats
} from "../fs";
import { FileHandleHandle } from "./handles";
import {
    toDirent,
    toStatFs,
    toStats,
    toStatsRecord,
    type EntryRecord,
    type StatFsRecord,
    type StatRecord
} from "./from-node";

async function readdirEntriesNative(path: string, recursive: boolean): Task<EntryRecord[]> {
    const result = await jsReaddirEntriesNative(path, recursive);
    return readEntryRecordList(result);
}
async function statfsNative(path: string): Task<StatFsRecord> {
    const result = await jsStatfsNative(path);
    return readStatFsRecord(result);
}
async function lstatNative(path: string, throwIfNoEntry: boolean): Task<StatRecord | null> {
    const result = await jsLstatNative(path, throwIfNoEntry);
    return readStatRecordOrNull(result);
}

function chmodNative(path: string, mode: uint32): Task<void> {
    return jsChmodNative(path, float64(mode));
}

function cpNative(from: string, to: string, settings: CopySettings): Task<void> {
    return jsCpNative(from, to, sendCopySettings(settings));
}
async function* globEntries(
    pattern: owned<string>, cwd: owned<string | null>, exclude: owned<string[] | null>
): AsyncSequence<string> {
    const reader = exclude === null ? jsGlobEntries(pattern, cwd) : jsGlobEntries(pattern, cwd, exclude);
    try {
        while (true) {
            const name = await reader.next();
            if (name === null) return;
            yield name;
        }
    } finally {
        await reader.close();
    }
}

export async function access(path: string): Task<void> {
    await nodeAccess(path);
}

export async function access(path: string, mode: uint32): Task<void> {
    await nodeAccess(path, float64(mode));
}

export async function appendFile(path: string, data: string): Task<void> {
    await nodeAppendFile(path, data);
}

export async function appendFile(path: string, data: owned<uint8[]>): Task<void> {
    await appendBytesNative(path, move(data));
}

export async function chmod(path: string, mode: uint32): Task<void> {
    validateMode(mode);
    await chmodNative(path, mode);
}

export async function chown(path: string, uid: int32, gid: int32): Task<void> {
    await nodeChown(path, float64(uid), float64(gid));
}

export async function copyFile(from: string, to: string): Task<void> {
    await nodeCopyFile(from, to);
}

export async function cp(from: string, to: string): Task<void> {
    await cp(from, to, new CopyOptions());
}

export async function cp(from: string, to: string, options: CopyOptions): Task<void> {
    await cpNative(from, to, copySettings(options));
}

export function glob(pattern: string): AsyncSequence<string> {
    return globEntries(pattern, null, null);
}

export function glob(pattern: string, options: owned<GlobOptions>): AsyncSequence<string> {
    const { cwd, exclude } = move(options);
    return globEntries(pattern, cwd, move(exclude));
}

export async function lchown(path: string, uid: int32, gid: int32): Task<void> {
    await nodeLchown(path, float64(uid), float64(gid));
}

export async function link(existing: string, path: string): Task<void> {
    await nodeLink(existing, path);
}

export async function lstat(path: string): Task<Stats> {
    const found = await nodeLstat(path);
    return toStats(found);
}

export async function lstat(path: string, options: StatOptions): Task<Stats | null> {
    const throwIfNoEntry = options.throwIfNoEntry ?? true;
    const snapshot = await lstatNative(path, throwIfNoEntry);
    if (snapshot === null) {
        return null;
    }
    return toStatsRecord(snapshot);
}

export async function lutimes(
    path: string,
    atimeSeconds: float64,
    mtimeSeconds: float64
): Task<void> {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    await utimesNative(path, false, atimeSeconds, mtimeSeconds);
}

export async function mkdir(path: string): Task<void> {
    await nodeMkdir(path);
}

export async function mkdir(path: string, options: MakeDirectoryOptions): Task<string | null> {
    const recursive = options.recursive ?? false;
    return await mkdirNative(path, recursive);
}

export async function mkdtemp(prefix: string): Task<string> {
    const path = await nodeMkdtemp(prefix);
    return path;
}

export function open(path: string): Task<FileHandle> {
    return openTask(path, "r", false, 0);
}

export function open(path: string, options: OpenOptions): Task<FileHandle> {
    const mode = options.mode;
    if (mode !== null) {
        return openTask(path, options.flags, true, mode);
    }
    return openTask(path, options.flags, false, 0);
}

export function opendir(path: string): AsyncSequence<Dirent> {
    return opendirSequence(copy(path));
}

export async function readFile(path: string): Task<uint8[]> {
    const data = await readBytesNative(path);
    return move(data);
}

export async function readFile(path: string, encoding: string): Task<string> {
    validateTextEncoding(encoding);
    return await readTextNative(path, encoding);
}

export async function readdir(path: string): Task<string[]> {
    const names = await nodeReaddir(path);
    return move(names);
}

export async function readdir(path: string, options: ReadDirectoryOptions): Task<string[]> {
    const recursive = options.recursive ?? false;
    const names = await readdirNamesNative(path, recursive);
    return move(names);
}

export async function readdirEntries(path: string): Task<Dirent[]> {
    const records = await readdirEntriesNative(path, false);
    return toDirents(records);
}

export async function readdirEntries(
    path: string,
    options: ReadDirectoryEntriesOptions
): Task<Dirent[]> {
    const recursive = options.recursive ?? false;
    const records = await readdirEntriesNative(path, recursive);
    return toDirents(records);
}

export async function readlink(path: string): Task<string> {
    const target = await nodeReadlink(path);
    return target;
}

export async function rename(from: string, to: string): Task<void> {
    await nodeRename(from, to);
}

export async function rm(path: string): Task<void> {
    await nodeRm(path);
}

export async function rm(path: string, options: RmOptions): Task<void> {
    let native = new NodeRmOptions();
    native.force = options.force;
    native.recursive = options.recursive;
    await nodeRm(path, native);
}

export async function rmdir(path: string): Task<void> {
    await nodeRmdir(path);
}

export async function stat(path: string): Task<Stats> {
    const found = await nodeStat(path);
    return toStats(found);
}

export async function statfs(path: string): Task<StatFs> {
    const found = await statfsNative(path);
    return toStatFs(found);
}

export async function symlink(target: string, path: string): Task<void> {
    await nodeSymlink(target, path);
}

export async function symlink(target: string, path: string, type: string): Task<void> {
    if (type === "file") {
        await nodeSymlink(target, path, "file");
        return;
    }
    if (type === "dir") {
        await nodeSymlink(target, path, "dir");
        return;
    }
    if (type === "junction") {
        await nodeSymlink(target, path, "junction");
        return;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The symlink type must be file, dir or junction");
}

export async function truncate(path: string, length: int64): Task<void> {
    validateLength(length);
    await nodeTruncate(path, float64(length));
}

export async function unlink(path: string): Task<void> {
    await nodeUnlink(path);
}

export async function utimes(
    path: string,
    atimeSeconds: float64,
    mtimeSeconds: float64
): Task<void> {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    await utimesNative(path, true, atimeSeconds, mtimeSeconds);
}

export async function writeFile(path: string, data: string): Task<void> {
    await nodeWriteFile(path, data);
}

export async function writeFile(path: string, data: owned<uint8[]>): Task<void> {
    await writeBytesNative(path, move(data));
}

async function* opendirSequence(path: owned<string>): AsyncSequence<Dirent> {
    const reader = directoryEntries(path);
    try {
        while (true) {
            const entry = await reader.next();
            if (entry === null) return;
            yield toDirent(readEntryRecord(entry));
        }
    } finally {
        await reader.close();
    }
}

async function openTask(
    path: string,
    flags: string,
    hasMode: boolean,
    mode: uint32
): Task<FileHandle> {
    validateMode(mode);
    const handle = await FileHandleHandle.openAsync(path, flags, hasMode, mode);
    return new FileHandle(move(handle));
}

export { watchAsync as watch } from "./watcher";

function readEntryRecord(item: HostEntryRecord_Object): EntryRecord {
    return {
        name: item.name(),
        parentPath: item.parentPath(),
        file: item.file(),
        folder: item.folder(),
        link: item.link(),
        fifo: item.fifo(),
        socket: item.socket(),
        blockDevice: item.blockDevice(),
        characterDevice: item.characterDevice()
    };
}

function readEntryRecordList(items: HostEntryRecord_Object[]): EntryRecord[] {
    let result: EntryRecord[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(readEntryRecord(item));
    return move(result);
}

function readStatFsRecord(item: HostStatFsRecord_Object): StatFsRecord {
    return {
        type: int64From(item.type()),
        bsize: int64From(item.bsize()),
        blocks: int64From(item.blocks()),
        bfree: int64From(item.bfree()),
        bavail: int64From(item.bavail()),
        files: int64From(item.files()),
        ffree: int64From(item.ffree())
    };
}

function readStatRecord(item: HostStatRecord_Object): StatRecord {
    return {
        size: item.size(),
        mtimeMs: item.mtimeMs(),
        file: item.file(),
        folder: item.folder(),
        link: item.link()
    };
}

function readStatRecordOrNull(item: HostStatRecord_Object | null): StatRecord | null {
    if (item === null) return null;
    return readStatRecord(item);
}

function sendCopySettings(item: CopySettings): HostCopySettings {
    return new HostCopySettings(
        item.recursive,
        item.dereference,
        item.force,
        item.errorOnExist,
        item.preserveTimestamps,
        item.verbatimSymlinks
    );
}
