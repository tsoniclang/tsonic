import { File, FileInfo, FileAccess, FileMode, FileOptions, FileShare, RandomAccess, UnixFileMode } from "System.IO";
import { file as handle, service, Endpoint } from "./io";
import {
    changeMode as hostMode, open as hostOpen,
    truncateOpen as hostTruncate, syncFile as hostSync
} from "./host/fs";

export {
    statNumbers, removeFile, removeFolder, accessPath, changeOwner, changeTimes,
    fileSystemNumbers, directoryEntries, createDirectory, rename, removeTree, statFile
} from "./host/fs";
export type { Entries } from "./host/fs";

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) File.CreateSymbolicLink(path, target);
    else File.CreateHardLink(path, target);
}

export function readLink(path: string): string {
    const target = new FileInfo(path).LinkTarget();
    if (target === null) throw new Error("EINVAL: Expected a symbolic link");
    return target;
}

export function changeMode(file: string | Endpoint, mode: uint32): void {
    const permissions = new UnixFileMode(int32(mode));
    if (is<string>(file)) File.SetUnixFileMode(file, permissions);
    else {
        const lease = file.acquire();
        if (service(lease)) hostMode(file, mode);
        else File.SetUnixFileMode(handle(lease), permissions);
    }
}

export function truncateOpen(port: Endpoint, length: int64): void {
    const lease = port.acquire();
    if (service(lease)) hostTruncate(port, length);
    else RandomAccess.SetLength(handle(lease), length);
}

export function syncFile(port: Endpoint): void {
    const lease = port.acquire();
    if (service(lease)) hostSync(port);
    else RandomAccess.FlushToDisk(handle(lease));
}

function openMode(flags: uint32): FileMode {
    if ((flags & 32) !== 0) return FileMode.CreateNew();
    if ((flags & 8) !== 0) return (flags & 4) !== 0 ? FileMode.Create() : FileMode.Truncate();
    return (flags & 4) !== 0 ? FileMode.OpenOrCreate() : FileMode.Open();
}

export function open(path: string, flags: uint32, mode: uint32): Endpoint {
    const access = flags & 3;
    if (access === 0 || flags > 127 || (flags & 16) !== 0 || ((flags & 4) !== 0 && mode !== 438)) {
        return hostOpen(path, flags, mode);
    }
    const options = (flags & 64) !== 0 ? FileOptions.WriteThrough() : FileOptions.None();
    const file = File.OpenHandle(path, openMode(flags), new FileAccess(int32(access)), new FileShare(7), options);
    return new Endpoint(file);
}
