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

export interface CopyOperations {
    inspect(path: string, follow: boolean): CopyEntry;
    existing(path: string, follow: boolean): CopyEntry | null;
    absolute(path: string): string;
    fullPath(path: string): string;
    listFolder(path: string): string[];
    makeFolder(path: string, parents: boolean): string | null;
    changeMode(path: string, permissions: uint32): void;
    copyFile(from: string, to: string, source: CopyEntry, timestamps: boolean): void;
    removeFile(path: string): void;
    readLink(path: string): string;
    makeLink(target: string, path: string): void;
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
    let end = path.end;
    while (end !== path.start) {
        const previous = end.previous();
        if (previous === null || (previous.code ?? 0) !== 47) break;
        end = previous;
    }
    if (end === path.start) return "/";
    const name = path.slice(path.start, end);
    const mark = name.findLast("/");
    if (mark === null) return ".";
    return mark === name.start ? "/" : name.slice(name.start, mark);
}

function child(folder: string, name: string): string {
    return folder.endsWith("/") ? folder + name : folder + "/" + name;
}

export function linkTarget(folder: string, link: string, verbatim: boolean): string {
    if (verbatim || link.startsWith("/")) return link;
    let normalized: string[] = [];
    for (const part of child(folder, link).split("/")) {
        if (part.isEmpty || part === ".") continue;
        if (part === "..") {
            if (normalized.count !== 0) normalized.pop();
        } else normalized.add(part);
    }
    return "/" + normalized.join("/");
}

function cycle(): never {
    throw new Error("ERR_FS_CP_EINVAL: Cannot copy a directory into itself");
}

function checkParents(io: CopyOperations, identity: string, path: string): void {
    let dir = parent(io.absolute(path));
    while (io.existing(dir, true) === null) {
        const next = parent(dir);
        if (next === dir) throw new Error("ERR_FS_CP_EINVAL: Cannot resolve destination parent");
        dir = next;
    }
    dir = io.fullPath(dir);
    while (true) {
        if (io.inspect(dir, true).identity === identity) cycle();
        const next = parent(dir);
        if (next === dir) break;
        dir = next;
    }
}

export function shouldCopy(source: CopyEntry, destination: CopyEntry | null, policy: CopyPolicy): boolean {
    if (source.kind === 1) throw new Error("ERR_FS_CP_FIFO_PIPE: Cannot copy a FIFO");
    if (source.kind === 12) throw new Error("ERR_FS_CP_SOCKET: Cannot copy a socket");
    if (source.kind !== 4 && source.kind !== 8 && source.kind !== 10) {
        throw new Error("ERR_FS_CP_UNKNOWN: Unsupported file type");
    }
    if (source.kind === 4 && !policy.recursive) throw new Error("ERR_FS_EISDIR: Directory requires recursion");
    if (destination === null) return true;
    if (source.identity === destination.identity) {
        throw new Error("ERR_FS_CP_EINVAL: Source and destination must not be the same");
    }
    if (source.kind === 4) {
        if (destination.kind !== 4) throw new Error("ERR_FS_CP_DIR_TO_NON_DIR: Cannot overwrite a non-directory");
        return true;
    }
    if (destination.kind === 4) throw new Error("ERR_FS_CP_NON_DIR_TO_DIR: Cannot overwrite a directory");
    if (policy.force) return true;
    if (policy.errorOnExist) throw new Error("ERR_FS_CP_EEXIST: Target already exists");
    return false;
}

class Traversal {
    private active: Set<string>;
    private pending: (Enter | Leave)[];

    constructor(from: string, to: string) {
        this.active = new Set<string>();
        this.pending = [new Enter(from, to)];
    }

    private expand(this: mut<Traversal>, io: CopyOperations, item: Enter, source: CopyEntry, create: boolean): void {
        if (create) io.makeFolder(item.to, false);
        const target = io.inspect(item.to, true);
        if (target.identity === source.identity || this.active.has(target.identity)) cycle();
        this.active.add(source.identity);
        this.active.add(target.identity);
        this.pending.add(new Leave(item.to, source.identity, target.identity, create ? source.permissions : null));
        const entries = io.listFolder(item.from);
        for (let i = entries.count; i > 0; i -= 1) {
            const name = entries[i - 1];
            this.pending.add(new Enter(child(item.from, name), child(item.to, name)));
        }
    }

    private enter(this: mut<Traversal>, io: CopyOperations, item: Enter, policy: CopyPolicy): void {
        const source = io.inspect(item.from, policy.links.follow);
        if (this.active.has(source.identity)) cycle();
        const target = io.existing(item.to, policy.links.follow);
        if (!shouldCopy(source, target, policy)) return;
        if (source.kind === 4 && this.active.count === 0) checkParents(io, source.identity, item.to);
        if (target === null) io.makeFolder(parent(item.to), true);
        if (source.kind === 4) {
            this.expand(io, item, source, target === null);
            return;
        }
        if (source.kind === 10) {
            const stored = io.readLink(item.from);
            const absolute = parent(io.absolute(item.from));
            const link = linkTarget(absolute, stored, policy.links.verbatim);
            if (target !== null) io.removeFile(item.to);
            io.makeLink(link, item.to);
            return;
        }
        if (target !== null) io.removeFile(item.to);
        io.copyFile(item.from, item.to, source, policy.timestamps);
    }

    run(this: mut<Traversal>, io: CopyOperations, policy: CopyPolicy): void {
        while (this.pending.count !== 0) {
            const item = this.pending.remove(this.pending.count - 1);
            if (is<Enter>(item)) {
                this.enter(io, item, policy);
            } else {
                if (item.permissions !== null) io.changeMode(item.path, item.permissions);
                this.active.remove(item.source);
                this.active.remove(item.destination);
            }
        }
    }
}

export function copyTree(io: CopyOperations, from: string, to: string, policy: CopyPolicy): void {
    let traversal = new Traversal(from, to);
    traversal.run(io, policy);
}
