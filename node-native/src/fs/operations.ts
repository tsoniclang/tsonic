import { decodeBytes } from "common:buffer";
import { copyTree } from "common:fs/tree";
import type { CopyPolicy } from "common:fs/types";
import { readBytes, rename } from "platform:fs";
import { FileTree } from "./tree";

function checkPath(path: string): void {
    if (path.contains("\x00")) throw new Error("ERR_INVALID_ARG_VALUE: NUL in path");
    if (path.isEmpty) throw new Error("ENOENT: no such file or directory");
}

export function renameEntry(source: string, target: string): void {
    checkPath(source);
    checkPath(target);
    rename(source, target);
}

export function cpNative(from: string, to: string, policy: owned<CopyPolicy>): void {
    checkPath(from);
    checkPath(to);
    copyTree(new FileTree(), from, to, policy);
}

export function readText(path: string, encoding: string): string {
    const data = readBytes(path);
    return decodeBytes(data, encoding);
}
