import { int64From } from "common:numbers/exact";
import {
    HostCopySettings,
    HostEntryRecord_Object,
    HostStatFsRecord_Object,
    HostStatRecord_Object,
    appendBytesNative,
    chmodNative as jsChmodNative,
    cpNative as jsCpNative,
    globOptionsNative as jsGlobOptionsNative,
    mkdirNative,
    readBytesNative,
    readTextNative,
    readdirEntriesNative as jsReaddirEntriesNative,
    readdirNamesNative,
    statNative as jsStatNative,
    statfsNative as jsStatfsNative,
    utimesNative,
    writeBytesNative
} from "./fs/host.js";
import { toDirents, validateLength, validateMode, validatePosition } from "./fs/from-node";
import { CopySettings, copySettings, validateTextEncoding, validateTime } from "./fs/options";
import {
    accessSync as nodeAccessSync,
    appendFileSync as nodeAppendFileSync,
    chownSync as nodeChownSync,
    copyFileSync as nodeCopyFileSync,
    existsSync as nodeExistsSync,
    globSync as nodeGlobSync,
    lchownSync as nodeLchownSync,
    linkSync as nodeLinkSync,
    lstatSync as nodeLstatSync,
    mkdirSync as nodeMkdirSync,
    mkdtempSync as nodeMkdtempSync,
    opendirSync as nodeOpendirSync,
    readdirSync as nodeReaddirSync,
    readlinkSync as nodeReadlinkSync,
    realpathSync as nodeRealpathSync,
    renameSync as nodeRenameSync,
    rmSync as nodeRmSync,
    rmdirSync as nodeRmdirSync,
    statSync as nodeStatSync,
    symlinkSync as nodeSymlinkSync,
    truncateSync as nodeTruncateSync,
    unlinkSync as nodeUnlinkSync,
    writeFileSync as nodeWriteFileSync,
    RmOptions as NodeRmOptions
} from "fs";
import {
    toStatFs,
    toStats,
    toStatsRecord,
    type EntryRecord,
    type StatFsRecord,
    type StatRecord
} from "./fs/from-node";
import { FileHandleHandle } from "./fs/handles";
import {
    CopyOptions,
    GlobOptions,
    MakeDirectoryOptions,
    OpenOptions,
    ReadDirectoryEntriesOptions,
    ReadDirectoryOptions,
    RmOptions,
    StatOptions
} from "./fs/options";
import { Dirent, StatFs, Stats } from "./fs/stats";

export {
    CopyOptions,
    GlobOptions,
    MakeDirectoryOptions,
    OpenOptions,
    ReadDirectoryEntriesOptions,
    ReadDirectoryOptions,
    RmOptions,
    StatOptions,
    StreamOptions,
    WatchOptions,
    WriteStreamOptions
} from "./fs/options";
export { Dirent, StatFs, Stats, WatchEvent } from "./fs/stats";
export { createReadStream, createWriteStream } from "./fs/streams";
export { FSWatcher, watch } from "./fs/watcher";

function statNative(path: string, follow: boolean, throwIfNoEntry: boolean): StatRecord | null {
    return readStatRecordOrNull(jsStatNative(path, follow, throwIfNoEntry));
}

function readdirEntriesNative(path: string, recursive: boolean): EntryRecord[] {
    return readEntryRecordList(jsReaddirEntriesNative(path, recursive));
}
function statfsNative(path: string): StatFsRecord {
    return readStatFsRecord(jsStatfsNative(path));
}
function globOptionsNative(pattern: string, cwd: string | null, exclude: string[] | null): string[] {
    if (exclude === null) return jsGlobOptionsNative(pattern, cwd);
    return jsGlobOptionsNative(pattern, cwd, exclude);
}

function chmodNative(path: string, mode: uint32): void {
    jsChmodNative(path, float64(mode));
}

function cpNative(from: string, to: string, settings: CopySettings): void {
    jsCpNative(from, to, sendCopySettings(settings));
}

export class constants {
    private constructor() {}
    static readonly F_OK: uint32 = 0;
    static readonly R_OK: uint32 = 4;
    static readonly W_OK: uint32 = 2;
    static readonly X_OK: uint32 = 1;
}

export class FileHandle {
    private readonly handle: FileHandleHandle;

    constructor(handle: owned<FileHandleHandle>) {
        this.handle = move(handle);
    }

    async read(position: int64 | null, length: uint32): Task<uint8[]> {
        validatePosition(position);
        return await this.handle.readAsync(position, length);
    }

    async write(data: owned<uint8[]>, position: int64 | null): Task<uint32> {
        validatePosition(position);
        return await this.handle.writeAsync(move(data), position);
    }

    async write(data: string, position: int64 | null): Task<uint32> {
        validatePosition(position);
        return await this.handle.writeTextAsync(data, position);
    }

    async stat(): Task<Stats> {
        const found = await this.handle.statAsync();
        return toStatsRecord(found);
    }

    async truncate(length: int64): Task<void> {
        validateLength(length);
        await this.handle.truncateAsync(length);
    }

    sync(): Task<void> {
        return this.handle.syncAsync();
    }

    close(): Task<void> {
        return this.handle.closeAsync();
    }

    readSync(buffer: mut<Slice<uint8>>, position: int64 | null): uint32 {
        validatePosition(position);
        return this.handle.read(position, buffer);
    }

    writeSync(data: Slice<uint8>, position: int64 | null): uint32 {
        validatePosition(position);
        return this.handle.write(data, position);
    }

    writeSync(data: string, position: int64 | null): uint32 {
        validatePosition(position);
        return this.handle.writeText(data, position);
    }

    closeSync(): void {
        this.handle.closeSync();
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }

    @drop
    release(this: mut<FileHandle>): void {
        this.handle.closeQuietly();
    }
}

export function accessSync(path: string): void { nodeAccessSync(path); }

export function accessSync(path: string, mode: uint32): void {
    nodeAccessSync(path, float64(mode));
}

export function appendFileSync(path: string, data: string): void { nodeAppendFileSync(path, data); }

export function appendFileSync(path: string, data: Slice<uint8>): void { appendBytesNative(path, data); }

export function chmodSync(path: string, mode: uint32): void {
    validateMode(mode);
    chmodNative(path, mode);
}

export function chownSync(path: string, uid: int32, gid: int32): void {
    nodeChownSync(path, float64(uid), float64(gid));
}

export function closeSync(file: FileHandle): void {
    file.closeSync();
}

export function copyFileSync(from: string, to: string): void { nodeCopyFileSync(from, to); }

export function cpSync(from: string, to: string): void { cpSync(from, to, new CopyOptions()); }

export function cpSync(from: string, to: string, options: CopyOptions): void {
    cpNative(from, to, copySettings(options));
}

export function existsSync(path: string): boolean { return nodeExistsSync(path); }

export function globSync(pattern: string): string[] { return nodeGlobSync(pattern); }

export function globSync(pattern: string, options: GlobOptions): string[] {
    return globOptionsNative(pattern, options.cwd, options.exclude);
}

export function lchownSync(path: string, uid: int32, gid: int32): void {
    nodeLchownSync(path, float64(uid), float64(gid));
}

export function linkSync(existing: string, path: string): void {
    nodeLinkSync(existing, path);
}

export function lstatSync(path: string): Stats { return toStats(nodeLstatSync(path)); }

export function lstatSync(path: string, options: StatOptions): Stats | null {
    const throwIfNoEntry = options.throwIfNoEntry ?? true;
    const snapshot = statNative(path, false, throwIfNoEntry);
    if (snapshot === null) {
        return null;
    }
    return toStatsRecord(snapshot);
}

export function lutimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    utimesNative(path, false, atimeSeconds, mtimeSeconds);
}

export function mkdirSync(path: string): void { nodeMkdirSync(path); }

export function mkdirSync(path: string, options: MakeDirectoryOptions): string | null {
    const recursive = options.recursive ?? false;
    return mkdirNative(path, recursive);
}

export function mkdtempSync(prefix: string): string { return nodeMkdtempSync(prefix); }

export function openSync(path: string): FileHandle {
    return openWithFlags(path, "r", false, 0);
}

export function openSync(path: string, options: OpenOptions): FileHandle {
    const mode = options.mode;
    if (mode !== null) {
        validateMode(mode);
        return openWithFlags(path, options.flags, true, mode);
    }
    return openWithFlags(path, options.flags, false, 0);
}

export function opendirSync(path: string): Sequence<Dirent> {
    return direntSequence(copy(path));
}

export function readFileSync(path: string): uint8[] { return readBytesNative(path); }

export function readFileSync(path: string, encoding: string): string {
    validateTextEncoding(encoding);
    return readTextNative(path, encoding);
}

export function readSync(
    file: FileHandle,
    buffer: mut<Slice<uint8>>,
    position: int64 | null
): uint32 {
    return file.readSync(buffer, position);
}

export function readdirEntriesSync(path: string): Dirent[] {
    return toDirents(readdirEntriesNative(path, false));
}

export function readdirEntriesSync(path: string, options: ReadDirectoryEntriesOptions): Dirent[] {
    return toDirents(readdirEntriesNative(path, options.recursive ?? false));
}

export function readdirSync(path: string): string[] { return nodeReaddirSync(path); }

export function readdirSync(path: string, options: ReadDirectoryOptions): string[] {
    const recursive = options.recursive ?? false;
    if (recursive) {
        return readdirNamesNative(path, true);
    }
    return nodeReaddirSync(path);
}

export function readlinkSync(path: string): string { return nodeReadlinkSync(path); }

export function realpathSync(path: string): string { return nodeRealpathSync(path); }

export function renameSync(from: string, to: string): void { nodeRenameSync(from, to); }

export function rmSync(path: string): void { nodeRmSync(path); }

export function rmSync(path: string, options: RmOptions): void {
    let native = new NodeRmOptions();
    native.force = options.force ?? false;
    native.recursive = options.recursive ?? false;
    nodeRmSync(path, native);
}

export function rmdirSync(path: string): void { nodeRmdirSync(path); }

export function statSync(path: string): Stats { return toStats(nodeStatSync(path)); }

export function statSync(path: string, options: StatOptions): Stats | null {
    const throwIfNoEntry = options.throwIfNoEntry ?? true;
    const snapshot = statNative(path, true, throwIfNoEntry);
    if (snapshot === null) {
        return null;
    }
    return toStatsRecord(snapshot);
}

export function statfsSync(path: string): StatFs {
    return toStatFs(statfsNative(path));
}

export function symlinkSync(target: string, path: string): void { nodeSymlinkSync(target, path); }

export function symlinkSync(target: string, path: string, type: string): void {
    if (type === "file") {
        nodeSymlinkSync(target, path, "file");
        return;
    }
    if (type === "dir") {
        nodeSymlinkSync(target, path, "dir");
        return;
    }
    if (type === "junction") {
        nodeSymlinkSync(target, path, "junction");
        return;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The symlink type must be file, dir or junction");
}

export function truncateSync(path: string, length: int64): void {
    validateLength(length);
    nodeTruncateSync(path, float64(length));
}

export function unlinkSync(path: string): void { nodeUnlinkSync(path); }

export function utimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    utimesNative(path, true, atimeSeconds, mtimeSeconds);
}

export function writeFileSync(path: string, data: string): void { nodeWriteFileSync(path, data); }

export function writeFileSync(path: string, data: Slice<uint8>): void { writeBytesNative(path, data); }

export function writeSync(
    file: FileHandle,
    data: Slice<uint8>,
    position: int64 | null
): uint32 {
    return file.writeSync(data, position);
}

export function writeSync(
    file: FileHandle,
    data: string,
    position: int64 | null
): uint32 {
    return file.writeSync(data, position);
}

function* direntSequence(path: owned<string>): Sequence<Dirent> {
    const directory = nodeOpendirSync(path);
    try {
        while (true) {
            const entry = directory.readSync();
            if (entry === null) break;
            const name = entry.name();
            if (!is<string>(name)) throw new Error("ERR_INVALID_ARG_TYPE: A UTF-8 directory entry must have a text name");
            yield new Dirent(
                name, entry.parentPath(), entry.isFile(), entry.isDirectory(),
                entry.isSymbolicLink(), entry.isFIFO(), entry.isSocket(),
                entry.isBlockDevice(), entry.isCharacterDevice()
            );
        }
    } finally {
        directory.closeSync();
    }
}

function openWithFlags(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandle {
    return new FileHandle(FileHandleHandle.open(path, flags, hasMode, mode));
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
