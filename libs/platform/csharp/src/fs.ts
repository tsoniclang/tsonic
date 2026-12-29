import { File, FileInfo, FileAccess, FileMode, FileOptions, FileShare, RandomAccess, UnixFileMode } from "System.IO";
import { handle, Endpoint } from "./io";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import { adopt } from "./transfer";
import { open as hostOpen } from "service:transfer";
import { statFile as hostStatFile } from "./descriptor";

export {
    statNumbers,
    removeFile,
    removeFolder,
    accessPath,
    changeOwner,
    changeTimes,
    fileSystemNumbers,
    directoryEntries,
    createDirectory,
    rename,
    removeTree,
} from "service:fs";
export type { Entries } from "service:fs";

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) {
        File.CreateSymbolicLink(path, target);
    } else {
        File.CreateHardLink(path, target);
    }
}

export function readLink(path: string): string {
    const target = new FileInfo(path).LinkTarget();
    if (target === null) {
        throw new Error("EINVAL: Expected a symbolic link");
    }
    return target;
}

export function changeMode(file: string | Endpoint, mode: uint32): void {
    const permissions = new UnixFileMode(int32(mode));
    if (is<string>(file)) {
        File.SetUnixFileMode(file, permissions);
    } else {
        const lease = file.acquire();
        File.SetUnixFileMode(handle(lease), permissions);
    }
}

export function truncateOpen(port: Endpoint, length: int64): void {
    const lease = port.acquire();
    RandomAccess.SetLength(handle(lease), length);
}

export function syncFile(port: Endpoint): void {
    const lease = port.acquire();
    RandomAccess.FlushToDisk(handle(lease));
}

export function statFile(port: Endpoint): int64[8] {
    const lease = port.acquire();
    return hostStatFile(lease.descriptor());
}

function openMode(flags: uint32): FileMode {
    if ((flags & 32) !== 0) {
        return FileMode.CreateNew;
    }
    if ((flags & 8) !== 0) {
        return (flags & 4) !== 0 ? FileMode.Create : FileMode.Truncate;
    }
    return (flags & 4) !== 0 ? FileMode.OpenOrCreate : FileMode.Open;
}

export function open(path: string, flags: uint32, mode: uint32): Endpoint {
    const access = flags & 3;
    if (access === 0 || flags > 127 || (flags & 16) !== 0 || ((flags & 4) !== 0 && mode !== 438)) {
        return adopt(new SafeFileHandle(int64(hostOpen(path, flags, mode)), true));
    }
    const options = (flags & 64) !== 0 ? FileOptions.WriteThrough : FileOptions.None;
    const file = File.OpenHandle(path, openMode(flags), new FileAccess(int32(access)), new FileShare(7), options);
    return adopt(file);
}
