import { File, FileInfo, RandomAccess, UnixFileMode } from "System.IO";
import { file as handle, service, type Endpoint } from "./io";
import {
    changeMode as hostMode, createLink as hostLink,
    truncateOpen as hostTruncate, syncFile as hostSync
} from "./host/fs";

export {
    statNumbers, removeFile, removeFolder, accessPath, changeOwner, changeTimes,
    fileSystemNumbers, directoryEntries, createDirectory, rename, removeTree, open, statFile
} from "./host/fs";
export type { Entries } from "./host/fs";

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) File.CreateSymbolicLink(path, target);
    else hostLink(target, path, false);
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
