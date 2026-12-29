import { Map, Set } from "../collections";
import { Mutex } from "../mutex";
import { replace } from "../ownership";
import { endsWith } from "../text";
import { adopt, type Endpoint, fileDescriptor } from "platform:io";
import { linux } from "platform:system/host";
import { type Info, observe, directory as scanDirectory } from "platform:fs/watch";
import { type Subscription, notifications, subscribe, unsubscribe, nextEvent } from "platform:fs/events";

export type WatchRecord = { kind: string; name: string };

type Entry = {
    device: uint64;
    inode: uint64;
    directory: boolean;
    subscription: Subscription;
    children: string[];
};

function child(parent: string, name: string): string {
    if (name === "") {
        return parent;
    }
    if (parent === "") {
        return name;
    }
    return parent.endsWith("/") ? parent + name : parent + "/" + name;
}

class Tree {
    private readonly root: string;
    private readonly basename: string;
    private readonly recursive: boolean;
    private entries: Map<string, Entry>;
    private paths: Map<int32, string>;
    private retired: Set<int32>;

    constructor(root: string, basename: string, recursive: boolean) {
        this.root = root;
        this.basename = basename;
        this.recursive = recursive;
        this.entries = new Map<string, Entry>();
        this.paths = new Map<int32, string>();
        this.retired = new Set<int32>();
    }

    private attach(this: mut<Tree>, fd: int32, path: string, info: Info): void {
        const subscription = subscribe(fd, child(this.root, path), info.directory, path === "");
        const key = subscription.key;
        if (this.paths.containsKey(key) || this.retired.contains(key)) {
            throw new Error("ESTALE: Reused watch identifier");
        }
        this.paths.set(key, path);
        this.entries.set(path, {
            device: info.device,
            inode: info.inode,
            directory: info.directory,
            subscription: move(subscription),
            children: [],
        });
    }

    private detach(this: mut<Tree>, fd: int32, path: string): void {
        let work: string[] = [path];
        while (work.len() !== 0) {
            const current = work.pop();
            if (current === null) {
                break;
            }
            const entry = this.entries.remove(current);
            if (entry === null) {
                continue;
            }
            for (const nested of entry.children) {
                work.push(nested);
            }
            const key = entry.subscription.key;
            this.paths.remove(key);
            if (linux()) {
                this.retired.insert(key);
            }
            unsubscribe(fd, key);
            // On Darwin dropping the entry closes its registered file.
        }
    }

    private unchanged(path: string, info: Info): boolean {
        const entry: borrow<Entry | null> = this.entries.get(path);
        return entry !== null && entry.device === info.device && entry.inode === info.inode;
    }

    private children(this: mut<Tree>, path: string, names: owned<string[]>): string[] {
        if (!this.entries.containsKey(path)) {
            throw new Error("ESTALE: Directory watch is gone");
        }
        return replace(this.entries[path].children, move(names));
    }

    private scan(this: mut<Tree>, fd: int32, path: string): string | null {
        let work: string[] = [path];
        let changed: string | null = null;
        while (work.len() !== 0) {
            const folder = work.pop();
            if (folder === null) {
                break;
            }
            let names: string[] = [];
            let present = new Set<string>();
            for (const { name, info } of scanDirectory(child(this.root, folder))) {
                if (info.symlink || (linux() && !info.directory)) {
                    continue;
                }
                const relative = child(folder, name);
                names.push(relative);
                present.insert(relative);
                if (this.unchanged(relative, info)) {
                    continue;
                }
                if (this.entries.containsKey(relative)) {
                    this.detach(fd, relative);
                }
                this.attach(fd, relative, info);
                if (folder === path) {
                    changed = changed === null ? relative : "";
                }
                if (this.recursive && info.directory) {
                    work.push(relative);
                }
            }
            const old = this.children(folder, move(names));
            for (const relative of old) {
                if (present.contains(relative)) {
                    continue;
                }
                this.detach(fd, relative);
                if (folder === path) {
                    changed = changed === null ? relative : "";
                }
            }
        }
        return changed;
    }

    start(this: mut<Tree>, fd: int32): void {
        const info = observe(this.root);
        this.attach(fd, "", info);
        if (info.directory && (this.recursive || !linux())) {
            this.scan(fd, "");
        }
    }

    private relative(key: int32): string {
        const path = this.paths.get(key);
        if (path === null) {
            throw new Error("ESTALE: Unknown watch identifier");
        }
        return path;
    }

    private directory(path: string): boolean {
        const entry: borrow<Entry | null> = this.entries.get(path);
        return entry !== null && entry.directory;
    }

    next(this: mut<Tree>, fd: int32): WatchRecord | null {
        while (true) {
            const event = nextEvent(fd);
            if (event === null) {
                return null;
            }
            if (this.retired.contains(event.key)) {
                if (event.detached) {
                    this.retired.remove(event.key);
                }
                continue;
            }
            const path = this.relative(event.key);
            if (event.detached || (event.lost && path === "")) {
                throw new Error("ESTALE: Filesystem watch invalidated");
            }
            let name = event.name === "" ? path : child(path, event.name);
            let rename = event.rename;
            if (event.lost) {
                this.detach(fd, path);
            } else if (event.subtree && this.directory(path) && (this.recursive || (!linux() && path === ""))) {
                const changed = this.scan(fd, path);
                if (!linux()) {
                    rename = true;
                    if (changed !== null && changed !== "") {
                        name = changed;
                    }
                }
            }
            return { kind: rename ? "rename" : "change", name: name === "" ? this.basename : name };
        }
    }
}

export class Watch {
    readonly port: Endpoint;
    private readonly tree: Mutex<Tree>;

    constructor(path: string, name: string, recursive: boolean) {
        const file = notifications();
        let tree = new Tree(path, name, recursive);
        tree.start(fileDescriptor(file));
        this.port = adopt(move(file));
        this.tree = new Mutex<Tree>(move(tree));
    }

    poll(): WatchRecord | null {
        const lease = this.port.acquire();
        let guard = this.tree.lock();
        return guard.value.next(lease.descriptor());
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): Watch {
    return new Watch(path, name, recursive);
}

export function watchNext(source: Watch): WatchRecord | null {
    return source.poll();
}
