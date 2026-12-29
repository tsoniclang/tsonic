import { isEmpty } from "common:text";
import { AsyncSequence } from "lang:sequences";
import { fileTimes } from "common:fs/times";
import {
    statNumbersTask,
    statOptionalTask,
    readBytesTask,
    readTextTask,
    writeBytesTask,
    writeTextTask,
    cpNative,
    copyContentsTask,
    makeFolderTask,
    makeTemporaryTask,
    listFolderTask,
    renameEntryTask,
    makeLinkTask,
    removeFileTask,
    removeEntryTask,
    accessPathTask,
    changeModeTask,
    changeOwnerTask,
    changeTimesTask,
    makeHardLinkTask,
    readLinkTask,
    removeFolderTask,
    truncateFileTask,
    fileSystemNumbersTask,
    directoryTask,
} from "common:fs/tasks";
import { copyPolicy } from "./copy";
import { Walk } from "./walk";
import { FileHandleHandle } from "common:fs/handle";
import { dirent, fileEncoding, toStats, validateLength } from "./from-native";
import {
    CopyOptions,
    Dirent,
    FileHandle,
    GlobOptions,
    OpenOptions,
    MakeDirectoryOptions,
    ReadDirectoryEntriesOptions,
    ReadDirectoryOptions,
    RmOptions,
    StatFs,
    StatOptions,
    Stats,
} from "../fs";

export { watchAsync as watch } from "./watcher";

export function access(path: string): Task<void> {
    return accessPathTask(path, 0);
}
export function access(path: string, mode: uint32): Task<void> {
    return accessPathTask(path, mode);
}
export function appendFile(path: string, data: string): Task<void> {
    return writeTextTask(path, data, true);
}
export function appendFile(path: string, data: owned<uint8[]>): Task<void> {
    return writeBytesTask(path, move(data), true);
}

export function chmod(path: string, mode: uint32): Task<void> {
    return changeModeTask(path, mode);
}

export function chown(path: string, uid: int32, gid: int32): Task<void> {
    return changeOwnerTask(path, uid, gid, true);
}
export async function cp(from: string, to: string): Task<void> {
    await cp(from, to, new CopyOptions());
}

export async function cp(from: string, to: string, options: CopyOptions): Task<void> {
    await cpNative(from, to, copyPolicy(options));
}

export function copyFile(from: string, to: string): Task<void> {
    return copyContentsTask(from, to);
}
export function lchown(path: string, uid: int32, gid: int32): Task<void> {
    return changeOwnerTask(path, uid, gid, false);
}
export function link(existing: string, path: string): Task<void> {
    return makeHardLinkTask(existing, path);
}

export async function lstat(path: string): Task<Stats> {
    return toStats(await statNumbersTask(path, false));
}

export async function lstat(path: string, options: StatOptions): Task<Stats | null> {
    const found = await statOptionalTask(path, false, options.throwIfNoEntry ?? true);
    return found === null ? null : toStats(found);
}

export async function lutimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void> {
    await changeTimesTask(path, fileTimes(atimeSeconds, mtimeSeconds), false);
}

export async function mkdir(path: string): Task<void> {
    await makeFolderTask(path, false);
}
export function mkdir(path: string, options: MakeDirectoryOptions): Task<string | null> {
    return makeFolderTask(path, options.recursive ?? false);
}

export function mkdtemp(prefix: string): Task<string> {
    return makeTemporaryTask(prefix);
}
export function readFile(path: string): Task<uint8[]> {
    return readBytesTask(path);
}

export async function readFile(path: string, encoding: string): Task<string> {
    return await readTextTask(path, fileEncoding(encoding));
}

export function readdir(path: string): Task<string[]> {
    return listFolderTask(path);
}
export function readlink(path: string): Task<string> {
    return readLinkTask(path);
}
export function rename(from: string, to: string): Task<void> {
    return renameEntryTask(from, to);
}
export function rm(path: string): Task<void> {
    return removeEntryTask(path, false, false);
}
export function rm(path: string, options: RmOptions): Task<void> {
    return removeEntryTask(path, options.force ?? false, options.recursive ?? false);
}
export function rmdir(path: string): Task<void> {
    return removeFolderTask(path);
}
export async function stat(path: string): Task<Stats> {
    return toStats(await statNumbersTask(path, true));
}

export async function statfs(path: string): Task<StatFs> {
    const found = await fileSystemNumbersTask(path);
    return new StatFs(found[0], found[1], found[2], found[3], found[4], found[5], found[6]);
}

export function symlink(target: string, path: string): Task<void> {
    return makeLinkTask(target, path);
}

export async function symlink(target: string, path: string, type: string): Task<void> {
    if (type !== "file" && type !== "dir" && type !== "junction") {
        throw new Error("ERR_INVALID_ARG_VALUE: The symlink type must be file, dir or junction");
    }
    await makeLinkTask(target, path);
}

export async function truncate(path: string, length: int64): Task<void> {
    validateLength(length);
    await truncateFileTask(path, length);
}

export function unlink(path: string): Task<void> {
    return removeFileTask(path);
}

export async function utimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): Task<void> {
    await changeTimesTask(path, fileTimes(atimeSeconds, mtimeSeconds), true);
}

export function writeFile(path: string, data: string): Task<void> {
    return writeTextTask(path, data, false);
}
export function writeFile(path: string, data: owned<uint8[]>): Task<void> {
    return writeBytesTask(path, move(data), false);
}

async function* directory(path: owned<string>, recursive: owned<boolean>): AsyncSequence<Dirent> {
    let walk = new Walk(path, recursive);
    while (true) {
        const parent = walk.next();
        if (parent === null) {
            break;
        }
        const folder = walk.path(parent);
        let page = await directoryTask(folder);
        const names = page.takeNames();
        const kinds = page.takeKinds();
        for (let j: uint32 = 0; j < names.len(); j += 1) {
            walk.include(parent, names[j], kinds[j], null);
            yield dirent(names[j], folder, kinds[j]);
        }
    }
}

export function opendir(path: string): AsyncSequence<Dirent> {
    return directory(path, false);
}

export function readdirEntries(path: string): Task<Dirent[]> {
    return readdirEntries(path, new ReadDirectoryEntriesOptions());
}

export async function readdirEntries(path: string, options: ReadDirectoryEntriesOptions): Task<Dirent[]> {
    let result: Dirent[] = [];
    for await (const entry of directory(path, options.recursive ?? false)) {
        result.push(move(entry));
    }
    return move(result);
}

async function* paths(walk: owned<Walk>, exclude: owned<string[] | null>): AsyncSequence<string> {
    while (true) {
        const parent = walk.next();
        if (parent === null) {
            break;
        }
        let kinds: uint8[] = [];
        let names: string[] = [];
        try {
            let page = await directoryTask(walk.path(parent));
            names = page.takeNames();
            kinds = page.takeKinds();
        } catch (error) {
            if (walk.ignore(error)) {
                continue;
            }
            throw move(error);
        }
        if (walk.rootMatch(parent)) {
            yield parent.isEmpty() ? "." : parent;
        }
        for (let j: uint32 = 0; j < names.len(); j += 1) {
            const name = walk.include(parent, names[j], kinds[j], exclude);
            if (name !== null) {
                yield name;
            }
        }
    }
}

export async function readdir(path: string, options: ReadDirectoryOptions): Task<string[]> {
    if (!(options.recursive ?? false)) {
        return await listFolderTask(path);
    }
    let result: string[] = [];
    for await (const name of paths(new Walk(path, true), null)) {
        result.push(name);
    }
    return move(result);
}

export function glob(pattern: string): AsyncSequence<string> {
    return paths(new Walk(".", pattern, null), null);
}

export function glob(pattern: string, options: owned<GlobOptions>): AsyncSequence<string> {
    const { cwd, exclude } = move(options);
    const walk = new Walk(cwd ?? ".", pattern, exclude);
    return paths(move(walk), move(exclude));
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

async function openTask(path: string, flags: string, hasMode: boolean, mode: uint32): Task<FileHandle> {
    const handle = await FileHandleHandle.openTask(path, flags, hasMode, mode);
    return new FileHandle(move(handle));
}
