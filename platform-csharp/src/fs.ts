import { File, FileInfo, RandomAccess, UnixFileMode } from "System.IO";
import type { Endpoint } from "./io";

export function readLink(path: string): string {
    const target = new FileInfo(path).LinkTarget();
    if (target === null) throw new Error("EINVAL: Expected a symbolic link");
    return target;
}

export function changeMode(file: string | Endpoint, mode: uint32): void {
    const permissions = new UnixFileMode(int32(mode));
    if (is<string>(file)) File.SetUnixFileMode(file, permissions);
    else File.SetUnixFileMode(file.file(), permissions);
}

export function truncateOpen(port: Endpoint, length: int64): void {
    RandomAccess.SetLength(port.file(), length);
}

export function syncFile(port: Endpoint): void {
    RandomAccess.FlushToDisk(port.file());
}
