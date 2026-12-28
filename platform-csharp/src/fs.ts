import { File, FileInfo, FileStream, RandomAccess, UnixFileMode } from "System.IO";
import { SafeFileHandle } from "Microsoft.Win32.SafeHandles";
import type { Endpoint } from "./io";

function handle(port: Endpoint): SafeFileHandle {
    if (!is<FileStream>(port)) throw new Error("EBADF: Expected an open file");
    return port.SafeFileHandle();
}

export function readLink(path: string): string {
    const target = new FileInfo(path).LinkTarget();
    if (target === null) throw new Error("EINVAL: Expected a symbolic link");
    return target;
}

export function changeMode(file: string | Endpoint, mode: uint32): void {
    const permissions = new UnixFileMode(int32(mode));
    if (is<string>(file)) File.SetUnixFileMode(file, permissions);
    else File.SetUnixFileMode(handle(file), permissions);
}

export function truncateOpen(port: Endpoint, length: int64): void {
    RandomAccess.SetLength(handle(port), length);
}

export function syncFile(port: Endpoint): void {
    RandomAccess.FlushToDisk(handle(port));
}
