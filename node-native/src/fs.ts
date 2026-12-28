import { rename } from "platform:fs";
import type { DirectoryPage } from "./fs/directory";
import { CopyPolicy, copyPolicy } from "./fs/copy";
import { Walk } from "./fs/walk";
import { FileHandleHandle } from "./fs/handle";
import { dirent, fileEncoding, toStats, validateLength, validatePosition } from "./fs/from-native";
import {
    CopyOptions, GlobOptions, MakeDirectoryOptions, OpenOptions, ReadDirectoryEntriesOptions, ReadDirectoryOptions,
    RmOptions, StatOptions, validateTime
} from "./fs/options";
import { Dirent, StatFs, Stats } from "./fs/stats";

export { FSWatcher, watch } from "./fs/watcher";
export { createReadStream, createWriteStream } from "./fs/streams";
export { Dirent, StatFs, Stats, WatchEvent } from "./fs/stats";
export {
    CopyOptions, GlobOptions, MakeDirectoryOptions, OpenOptions, ReadDirectoryEntriesOptions,
    ReadDirectoryOptions, RmOptions, StatOptions, StreamOptions, WatchOptions, WriteStreamOptions
} from "./fs/options";

declare function statNumbers(path: string, follow: boolean): int64[4];
declare function statOptional(path: string, follow: boolean, required: boolean): int64[4] | null;
declare function pathExists(path: string): boolean;
declare function readBytes(path: string): uint8[];
declare function readText(path: string, encoding: string): string;
declare function writeBytes(path: string, data: Slice<uint8>, append: boolean): void;
declare function writeText(path: string, data: string, append: boolean): void;
declare function cpNative(from: string, to: string, policy: owned<CopyPolicy>): void;
declare function copyContents(source: string, target: string): void;
declare function makeFolder(path: string, parents: boolean): string | null;
declare function makeTemporary(prefix: string): string;
declare function listFolder(path: string): string[];
declare function fullPath(path: string): string;
declare function makeLink(target: string, path: string): void;
declare function removeFile(path: string): void;
declare function removeEntry(path: string, force: boolean, recursive: boolean): void;

declare function accessPath(path: string, mode: uint32): void;
declare function changeMode(path: string, mode: uint32): void;
declare function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void;
declare function changeTimes(path: string, atime: float64, mtime: float64, follow: boolean): void;
declare function makeHardLink(path: string, destination: string): void;
declare function readLink(path: string): string;
declare function removeFolder(path: string): void;
declare function truncateFile(path: string, length: int64): void;
declare function fileSystemNumbers(path: string): int64[7];
declare function directoryPage(path: string): DirectoryPage;

export class constants {
    private constructor() {}
    static readonly F_OK: uint32 = 0;
    static readonly R_OK: uint32 = 4;
    static readonly W_OK: uint32 = 2;
    static readonly X_OK: uint32 = 1;
}

export function accessSync(path: string): void { accessPath(path, 0); }

export function accessSync(path: string, mode: uint32): void { accessPath(path, mode); }

export function chmodSync(path: string, mode: uint32): void {
    changeMode(path, mode);
}

export function chownSync(path: string, uid: int32, gid: int32): void { changeOwner(path, uid, gid, true); }

export function lchownSync(path: string, uid: int32, gid: int32): void { changeOwner(path, uid, gid, false); }

export function linkSync(existing: string, path: string): void { makeHardLink(existing, path); }

export function readlinkSync(path: string): string { return readLink(path); }

export function truncateSync(path: string, length: int64): void {
    validateLength(length);
    truncateFile(path, length);
}

export function rmdirSync(path: string): void { removeFolder(path); }

export function utimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    changeTimes(path, atimeSeconds, mtimeSeconds, true);
}

export function lutimesSync(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    validateTime(atimeSeconds);
    validateTime(mtimeSeconds);
    changeTimes(path, atimeSeconds, mtimeSeconds, false);
}

export function statfsSync(path: string): StatFs {
    const found = fileSystemNumbers(path);
    return new StatFs(found[0], found[1], found[2], found[3], found[4], found[5], found[6]);
}

export function appendFileSync(path: string, data: string): void { writeText(path, data, true); }

export function appendFileSync(path: string, data: Slice<uint8>): void { writeBytes(path, data, true); }

export function cpSync(from: string, to: string): void { cpSync(from, to, new CopyOptions()); }

export function cpSync(from: string, to: string, options: CopyOptions): void {
    cpNative(from, to, copyPolicy(options));
}

export function copyFileSync(from: string, to: string): void { copyContents(from, to); }

export function existsSync(path: string): boolean { return pathExists(path); }

export function lstatSync(path: string): Stats { return toStats(statNumbers(path, false)); }

export function mkdirSync(path: string): void { makeFolder(path, false); }

export function mkdirSync(path: string, options: MakeDirectoryOptions): string | null {
    return makeFolder(path, options.recursive ?? false);
}

export function mkdtempSync(prefix: string): string { return makeTemporary(prefix); }

export function readFileSync(path: string): uint8[] { return readBytes(path); }

export function readFileSync(path: string, encoding: string): string {
    return readText(path, fileEncoding(encoding));
}

export function readdirSync(path: string): string[] { return listFolder(path); }

export function realpathSync(path: string): string { return fullPath(path); }

function checkPath(path: string): void {
    if (path.contains("\x00")) throw new Error("ERR_INVALID_ARG_VALUE: NUL in path");
    if (path.isEmpty) throw new Error("ENOENT: no such file or directory");
}

export function renameSync(from: string, to: string): void {
    checkPath(from);
    checkPath(to);
    rename(from, to);
}

export function rmSync(path: string): void { removeEntry(path, false, false); }

export function rmSync(path: string, options: RmOptions): void {
    removeEntry(path, options.force ?? false, options.recursive ?? false);
}

export function statSync(path: string): Stats { return toStats(statNumbers(path, true)); }

export function symlinkSync(target: string, path: string): void { makeLink(target, path); }

export function unlinkSync(path: string): void { removeFile(path); }

export function writeFileSync(path: string, data: string): void { writeText(path, data, false); }

export function writeFileSync(path: string, data: Slice<uint8>): void { writeBytes(path, data, false); }

function statWithOptions(path: string, follow: boolean, options: StatOptions): Stats | null {
    const values = statOptional(path, follow, options.throwIfNoEntry ?? true);
    return values === null ? null : toStats(values);
}

export function statSync(path: string, options: StatOptions): Stats | null {
    return statWithOptions(path, true, options);
}

export function lstatSync(path: string, options: StatOptions): Stats | null {
    return statWithOptions(path, false, options);
}

export function symlinkSync(target: string, path: string, type: string): void {
    if (type !== "file" && type !== "dir" && type !== "junction") {
        throw new Error("ERR_INVALID_ARG_VALUE: The symlink type must be file, dir or junction");
    }
    makeLink(target, path);
}

function* directory(path: owned<string>, recursive: owned<boolean>): Sequence<Dirent> {
    let walk = new Walk(path, recursive);
    while (true) {
        const parent = walk.next();
        if (parent === null) break;
        const folder = walk.path(parent);
        let page = directoryPage(folder);
        const names = page.takeNames();
        const kinds = page.takeKinds();
        for (let j: uint32 = 0; j < names.count; j += 1) {
            walk.include(parent, names[j], kinds[j], null);
            yield dirent(names[j], folder, kinds[j]);
        }
    }
}

export function opendirSync(path: string): Sequence<Dirent> { return directory(path, false); }

export function readdirEntriesSync(path: string): Dirent[] {
    return readdirEntriesSync(path, new ReadDirectoryEntriesOptions());
}

export function readdirEntriesSync(path: string, options: ReadDirectoryEntriesOptions): Dirent[] {
    let result: Dirent[] = [];
    for (const entry of directory(path, options.recursive ?? false)) result.add(move(entry));
    return move(result);
}

function paths(walk: owned<Walk>, exclude: string[] | null): string[] {
    let result: string[] = [];
    while (true) {
        const parent = walk.next();
        if (parent === null) break;
        let kinds: uint8[] = [];
        let names: string[] = [];
        try {
            let page = directoryPage(walk.path(parent));
            names = page.takeNames();
            kinds = page.takeKinds();
        } catch (error) {
            if (walk.ignore(error.message)) continue;
            throw move(error);
        }
        if (walk.rootMatch(parent)) result.add(parent.isEmpty ? "." : parent);
        for (let j: uint32 = 0; j < names.count; j += 1) {
            const name = walk.include(parent, names[j], kinds[j], exclude);
            if (name !== null) result.add(name);
        }
    }
    return move(result);
}

export function readdirSync(path: string, options: ReadDirectoryOptions): string[] {
    if (!(options.recursive ?? false)) return listFolder(path);
    return paths(new Walk(path, true), null);
}

export function globSync(pattern: string): string[] { return globSync(pattern, new GlobOptions()); }

export function globSync(pattern: string, options: GlobOptions): string[] {
    return paths(new Walk(options.cwd ?? ".", pattern, options.exclude), options.exclude);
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
        return toStats(found);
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

export function closeSync(file: FileHandle): void {
    file.closeSync();
}

export function openSync(path: string): FileHandle {
    return openWithFlags(path, "r", false, 0);
}

export function openSync(path: string, options: OpenOptions): FileHandle {
    const mode = options.mode;
    if (mode !== null) {
        return openWithFlags(path, options.flags, true, mode);
    }
    return openWithFlags(path, options.flags, false, 0);
}

export function readSync(
    file: FileHandle,
    buffer: mut<Slice<uint8>>,
    position: int64 | null
): uint32 {
    return file.readSync(buffer, position);
}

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

function openWithFlags(path: string, flags: string, hasMode: boolean, mode: uint32): FileHandle {
    return new FileHandle(FileHandleHandle.open(path, flags, hasMode, mode));
}
