import { Set } from "../collections";
import {
    previous as textPrevious,
    code,
    end as textEnd,
    endsWith,
    findLast,
    isEmpty,
    join,
    slice,
    split,
    start,
    startsWith,
} from "../text";
import { changeMode, changeTimes, copyContents, readLink, removeFile, statNumbers } from "./files";
import { checkPath } from "./validate";
import { listFolder, makeFolder, makeLink, statOptional } from "./operations";
import { absolutePath, fullPath } from "./paths";
import type { CopyPolicy } from "./types";

// A stable device and file identity, never a pathname. Kinds use DirectoryPage's codes.
export class CopyEntry {
    readonly identity: string;
    readonly kind: uint8;
    readonly permissions: uint32;
    readonly times: int64[4];

    constructor(identity: string, kind: uint8, permissions: uint32, times: owned<int64[4]>) {
        this.identity = identity;
        this.kind = kind;
        this.permissions = permissions;
        this.times = move(times);
    }
}

function entry(words: int64[8]): CopyEntry {
    const identity = `${words[4]}:${words[5]}`;
    const kind = uint8((words[0] & 61440) >> 12);
    const permissions = uint32(words[0] & 4095);
    return new CopyEntry(identity, kind, permissions, [words[6], words[7], words[2], words[3]]);
}

function inspect(path: string, follow: boolean): CopyEntry {
    return entry(statNumbers(path, follow));
}

function existing(path: string, follow: boolean): CopyEntry | null {
    const status = statOptional(path, follow, false);
    return status === null ? null : entry(status);
}

function copyFile(from: string, to: string, source: CopyEntry, timestamps: boolean): void {
    copyContents(from, to);
    if (timestamps) {
        changeTimes(to, source.times, true);
    }
}

class Enter {
    readonly from: string;
    readonly to: string;

    constructor(from: string, to: string) {
        this.from = from;
        this.to = to;
    }
}

class Leave {
    readonly path: string;
    readonly source: string;
    readonly destination: string;
    readonly permissions: uint32 | null;

    constructor(path: string, source: string, destination: string, permissions: uint32 | null) {
        this.path = path;
        this.source = source;
        this.destination = destination;
        this.permissions = permissions;
    }
}

function parent(path: string): string {
    let end = path.textEnd();
    while (end.compare(path.start()) !== 0) {
        const previous = path.textPrevious(end);
        if (previous === null || (path.code(previous) ?? 0) !== 47) {
            break;
        }
        end = previous;
    }
    if (end.compare(path.start()) === 0) {
        return "/";
    }
    const name = path.slice(path.start(), end);
    const mark = name.findLast("/");
    if (mark === null) {
        return ".";
    }
    return mark.compare(name.start()) === 0 ? "/" : name.slice(name.start(), mark);
}

function child(folder: string, name: string): string {
    return folder.endsWith("/") ? folder + name : folder + "/" + name;
}

export function linkTarget(folder: string, link: string, verbatim: boolean): string {
    if (verbatim || link.startsWith("/")) {
        return link;
    }
    let normalized: string[] = [];
    for (const part of child(folder, link).split("/")) {
        if (part.isEmpty() || part === ".") {
            continue;
        }
        if (part === "..") {
            if (normalized.len() !== 0) {
                normalized.pop();
            }
        } else {
            normalized.push(part);
        }
    }
    return "/" + normalized.join("/");
}

function cycle(): never {
    throw new Error("ERR_FS_CP_EINVAL: Cannot copy a directory into itself");
}

function checkParents(identity: string, path: string): void {
    let dir = parent(absolutePath(path));
    while (existing(dir, true) === null) {
        const next = parent(dir);
        if (next === dir) {
            throw new Error("ERR_FS_CP_EINVAL: Cannot resolve destination parent");
        }
        dir = next;
    }
    dir = fullPath(dir);
    while (true) {
        if (inspect(dir, true).identity === identity) {
            cycle();
        }
        const next = parent(dir);
        if (next === dir) {
            break;
        }
        dir = next;
    }
}

export function shouldCopy(source: CopyEntry, destination: CopyEntry | null, policy: CopyPolicy): boolean {
    if (source.kind === 1) {
        throw new Error("ERR_FS_CP_FIFO_PIPE: Cannot copy a FIFO");
    }
    if (source.kind === 12) {
        throw new Error("ERR_FS_CP_SOCKET: Cannot copy a socket");
    }
    if (source.kind !== 4 && source.kind !== 8 && source.kind !== 10) {
        throw new Error("ERR_FS_CP_UNKNOWN: Unsupported file type");
    }
    if (source.kind === 4 && !policy.recursive) {
        throw new Error("ERR_FS_EISDIR: Directory requires recursion");
    }
    if (destination === null) {
        return true;
    }
    if (source.identity === destination.identity) {
        throw new Error("ERR_FS_CP_EINVAL: Source and destination must not be the same");
    }
    if (source.kind === 4) {
        if (destination.kind !== 4) {
            throw new Error("ERR_FS_CP_DIR_TO_NON_DIR: Cannot overwrite a non-directory");
        }
        return true;
    }
    if (destination.kind === 4) {
        throw new Error("ERR_FS_CP_NON_DIR_TO_DIR: Cannot overwrite a directory");
    }
    if (policy.force) {
        return true;
    }
    if (policy.errorOnExist) {
        throw new Error("ERR_FS_CP_EEXIST: Target already exists");
    }
    return false;
}

class Traversal {
    private active: Set<string>;
    private pending: (Enter | Leave)[];

    constructor(from: string, to: string) {
        this.active = new Set<string>();
        this.pending = [new Enter(from, to)];
    }

    private expand(this: mut<Traversal>, item: Enter, source: CopyEntry, create: boolean): void {
        if (create) {
            makeFolder(item.to, false);
        }
        const target = inspect(item.to, true);
        if (target.identity === source.identity || this.active.contains(target.identity)) {
            cycle();
        }
        this.active.insert(source.identity);
        this.active.insert(target.identity);
        this.pending.push(new Leave(item.to, source.identity, target.identity, create ? source.permissions : null));
        const entries = listFolder(item.from);
        for (let i = entries.len(); i > 0; i -= 1) {
            const name = entries[i - 1];
            this.pending.push(new Enter(child(item.from, name), child(item.to, name)));
        }
    }

    private enter(this: mut<Traversal>, item: Enter, policy: CopyPolicy): void {
        const source = inspect(item.from, policy.links.follow);
        if (this.active.contains(source.identity)) {
            cycle();
        }
        const target = existing(item.to, policy.links.follow);
        if (!shouldCopy(source, target, policy)) {
            return;
        }
        if (source.kind === 4 && this.active.len() === 0) {
            checkParents(source.identity, item.to);
        }
        if (target === null) {
            makeFolder(parent(item.to), true);
        }
        if (source.kind === 4) {
            this.expand(item, source, target === null);
            return;
        }
        if (source.kind === 10) {
            const stored = readLink(item.from);
            const absolute = parent(absolutePath(item.from));
            const link = linkTarget(absolute, stored, policy.links.verbatim);
            if (target !== null) {
                removeFile(item.to);
            }
            makeLink(link, item.to);
            return;
        }
        if (target !== null) {
            removeFile(item.to);
        }
        copyFile(item.from, item.to, source, policy.timestamps);
    }

    run(this: mut<Traversal>, policy: CopyPolicy): void {
        while (this.pending.len() !== 0) {
            const item = this.pending.remove(this.pending.len() - 1);
            if (is<Enter>(item)) {
                this.enter(item, policy);
            } else {
                if (item.permissions !== null) {
                    changeMode(item.path, item.permissions);
                }
                this.active.remove(item.source);
                this.active.remove(item.destination);
            }
        }
    }
}

export function cpNative(from: string, to: string, policy: owned<CopyPolicy>): void {
    checkPath(from);
    checkPath(to);
    let traversal = new Traversal(from, to);
    traversal.run(policy);
}
