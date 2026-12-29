import { isEmpty, join, split, startsWith } from "../text";
import { workingFolder } from "../process/context";
import { readLink, statNumbers } from "./files";
import { checkPath } from "./validate";

export function absolutePath(path: string): string {
    return path.startsWith("/") ? path : workingFolder() + "/" + path;
}

function prepend(pending: mut<string[]>, path: string): void {
    const parts = path.split("/");
    for (let i = parts.len(); i !== 0; i -= 1) {
        pending.push(parts[i - 1]);
    }
}

export function fullPath(path: string): string {
    checkPath(path);
    let pending: string[] = [];
    let prefix: string[] = [];
    prepend(pending, absolutePath(path));
    let links: uint32 = 0;
    while (pending.len() !== 0) {
        const part = pending.remove(pending.len() - 1);
        if (part.isEmpty() || part === ".") {
            continue;
        }
        if (part === "..") {
            if (prefix.len() !== 0) {
                prefix.pop();
            }
            continue;
        }
        prefix.push(part);
        const next = "/" + prefix.join("/");
        const info = statNumbers(next, false);
        const kind = info[0] & 61440;
        if (kind === 40960) {
            links += 1;
            if (links > 40) {
                throw new Error("ELOOP: Too many symbolic links");
            }
            const target = readLink(next);
            if (target.startsWith("/")) {
                prefix.clear();
            } else {
                prefix.pop();
            }
            prepend(pending, target);
        } else if (pending.len() !== 0 && kind !== 16384) {
            throw new Error("ENOTDIR: Expected a directory");
        }
    }
    return "/" + prefix.join("/");
}
