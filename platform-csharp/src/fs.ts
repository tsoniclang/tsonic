import { Directory, DirectoryInfo, File, FileAccess, FileInfo, FileMode } from "System.IO";
import { decode } from "./fs/content";

export function rename(source: string, target: string): void {
    if (Directory.Exists(source)) {
        Directory.Move(source, target);
        return;
    }
    if (File.Exists(target)) {
        File.Replace(source, target, null);
        return;
    }
    File.Move(source, target);
}

export function writeText(path: string, data: string, append: boolean): void {
    if (append) File.AppendAllText(path, data);
    else File.WriteAllText(path, data);
}

export function pathExists(path: string): boolean {
    return File.Exists(path) || Directory.Exists(path);
}

export function readBytes(path: string): uint8[] {
    return File.ReadAllBytes(path).toList();
}

export function readText(path: string, encoding: string): string {
    return decode(File.ReadAllBytes(path), encoding);
}

export function writeBytes(path: string, data: Slice<uint8>, append: boolean): void {
    if (append) File.AppendAllBytes(path, data);
    else File.WriteAllBytes(path, data);
}

export function copyContents(source: string, target: string): void {
    File.Copy(source, target, true);
}

export function listFolder(path: string): string[] {
    const entries = new DirectoryInfo(path).GetFileSystemInfos();
    let names: string[] = [];
    names.reserve(uint32(entries.length()));
    for (let i: int32 = 0; i < entries.length(); i += 1) names.add(entries.get(i).Name());
    return move(names);
}

export function makeLink(target: string, path: string): void {
    File.CreateSymbolicLink(path, target);
}

export function readLink(path: string): string {
    const link = new FileInfo(path).LinkTarget();
    if (link === null) throw new Error("Expected a symbolic link");
    return link;
}

export function removeFolder(path: string): void {
    if (new FileInfo(path).LinkTarget() !== null) throw new Error("Cannot remove a link as a directory");
    Directory.Delete(path, false);
}

export function truncateFile(path: string, length: int64): void {
    const stream = File.Open(path, FileMode.Open, FileAccess.Write);
    try { stream.SetLength(length); }
    finally { stream.Dispose(); }
}

// Expand links before interpreting the next component. In particular,
// "link/.." means the parent of the target, which can be elsewhere.
function prepend(pending: mut<string[]>, path: string): void {
    const parts = path.split("/");
    for (let i = parts.count; i !== 0; i -= 1) pending.add(parts[i - 1]);
}

function resolved(parts: string[]): string { return "/" + parts.join("/"); }

export function fullPath(path: string): string {
    if (path.isEmpty) throw new Error("Expected a nonempty path");
    let pending: string[] = [];
    let prefix: string[] = [];
    prepend(pending, path);
    if (!path.startsWith("/")) prepend(pending, Directory.GetCurrentDirectory());
    let links: uint32 = 0;
    while (pending.count !== 0) {
        const part = pending.remove(pending.count - 1);
        if (part.isEmpty || part === ".") continue;
        if (part === "..") {
            if (prefix.count !== 0) prefix.pop();
            continue;
        }
        prefix.add(part);
        const next = resolved(prefix);
        File.GetAttributes(next);
        const target = new FileInfo(next).LinkTarget();
        if (target !== null) {
            links += 1;
            if (links > 40) throw new Error("Too many symbolic links");
            if (target.startsWith("/")) prefix.clear();
            else prefix.pop();
            prepend(pending, target);
        } else if (pending.count !== 0 && !Directory.Exists(next)) {
            throw new Error("Expected a directory");
        }
    }
    return resolved(prefix);
}
