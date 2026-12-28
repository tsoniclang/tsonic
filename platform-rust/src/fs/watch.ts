import { metadata, read_dir, Metadata } from "std::fs";
import { HashMap, HashSet } from "std::collections";
import { Endpoint } from "../io";
import { linux } from "../system/host";
import { Subscription, notifications, subscribe, unsubscribe, nextEvent } from "./events";

export type WatchRecord = { kind: string, name: string };

type Entry = {
    device: uint64, inode: uint64, directory: boolean, subscription: Subscription, children: string[]
};

function child(parent: string, name: string): string {
    if (name === "") return parent;
    if (parent === "") return name;
    return parent.endsWith("/") ? parent + name : parent + "/" + name;
}

class Tree {
    private readonly root: string;
    private readonly basename: string;
    private readonly recursive: boolean;
    private entries: HashMap<string, Entry>;
    private paths: HashMap<int32, string>;
    private retired: HashSet<int32>;

    constructor(root: string, basename: string, recursive: boolean) {
        this.root = root;
        this.basename = basename;
        this.recursive = recursive;
        this.entries = new HashMap<string, Entry>();
        this.paths = new HashMap<int32, string>();
        this.retired = new HashSet<int32>();
    }

    private attach(this: mut<Tree>, fd: int32, path: string, info: Metadata): void {
        const subscription = subscribe(fd, child(this.root, path), info.is_dir(), path === "");
        const key = subscription.key;
        if (this.paths.contains_key(key) || this.retired.contains(key)) {
            throw new Error("ESTALE: Reused watch identifier");
        }
        this.paths.insert(key, path);
        this.entries.insert(path, {
            device: info.dev(), inode: info.ino(), directory: info.is_dir(),
            subscription: move(subscription), children: []
        });
    }

    private detach(this: mut<Tree>, fd: int32, path: string): void {
        let work: string[] = [path];
        while (work.count !== 0) {
            const current = work.pop();
            if (current === null) break;
            const entry = this.entries.remove(current);
            if (entry === null) continue;
            for (const nested of entry.children) work.add(nested);
            const key = entry.subscription.key;
            this.paths.remove(key);
            if (linux()) this.retired.insert(key);
            unsubscribe(fd, key);
            // On Darwin dropping the entry closes its registered file.
        }
    }

    private unchanged(path: string, info: Metadata): boolean {
        const entry = this.entries.get(path);
        return entry !== null && entry.device === info.dev() && entry.inode === info.ino();
    }

    private children(this: mut<Tree>, path: string, names: owned<string[]>): string[] {
        const entry = this.entries.get_mut(path);
        if (entry === null) throw new Error("ESTALE: Directory watch is gone");
        return replace(entry.children, move(names));
    }

    private scan(this: mut<Tree>, fd: int32, path: string): string | null {
        let work: string[] = [path];
        let changed: string | null = null;
        while (work.count !== 0) {
            const folder = work.pop();
            if (folder === null) break;
            let names: string[] = [];
            let present = new HashSet<string>();
            for (const item of read_dir(child(this.root, folder)).sequence()) {
                const component = item.file_name();
                const text = component.as_os_str().to_str();
                if (text === null) throw new Error("EINVAL: Invalid directory entry name");
                const info = item.metadata();
                if (info.is_symlink() || (linux() && !info.is_dir())) continue;
                const relative = child(folder, text);
                names.add(relative);
                present.insert(relative);
                if (this.unchanged(relative, info)) continue;
                if (this.entries.contains_key(relative)) this.detach(fd, relative);
                this.attach(fd, relative, info);
                if (folder === path) changed = changed === null ? relative : "";
                if (this.recursive && info.is_dir()) work.add(relative);
            }
            const old = this.children(folder, move(names));
            for (const relative of old) {
                if (present.contains(relative)) continue;
                this.detach(fd, relative);
                if (folder === path) changed = changed === null ? relative : "";
            }
        }
        return changed;
    }

    start(this: mut<Tree>, fd: int32): void {
        const info = metadata(this.root);
        this.attach(fd, "", info);
        if (info.is_dir() && (this.recursive || !linux())) this.scan(fd, "");
    }

    private relative(key: int32): string {
        const path = this.paths.get(key);
        if (path === null) throw new Error("ESTALE: Unknown watch identifier");
        return path;
    }

    private directory(path: string): boolean {
        const entry = this.entries.get(path);
        return entry !== null && entry.directory;
    }

    next(this: mut<Tree>, fd: int32): WatchRecord | null {
        while (true) {
            const event = nextEvent(fd);
            if (event === null) return null;
            if (this.retired.contains(event.key)) {
                if (event.detached) this.retired.remove(event.key);
                continue;
            }
            const path = this.relative(event.key);
            if (event.detached || (event.lost && path === "")) {
                throw new Error("ESTALE: Filesystem watch invalidated");
            }
            let name = event.name === "" ? path : child(path, event.name);
            let rename = event.rename;
            if (event.lost) this.detach(fd, path);
            else if (event.subtree && this.directory(path) && (this.recursive || (!linux() && path === ""))) {
                const changed = this.scan(fd, path);
                if (!linux()) {
                    rename = true;
                    if (changed !== null && changed !== "") name = changed;
                }
            }
            return { kind: rename ? "rename" : "change", name: name === "" ? this.basename : name };
        }
    }
}

export class Watch {
    readonly port: Endpoint;
    private readonly tree: Mutex<Tree>;

    constructor(port: Endpoint, tree: owned<Tree>) {
        this.port = port;
        this.tree = new Mutex<Tree>(move(tree));
    }

    poll(): WatchRecord | null {
        const lease = this.port.acquire();
        using guard = this.tree.lock();
        return guard.value.next(lease.descriptor());
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): Watch {
    const file = notifications();
    let tree = new Tree(path, name, recursive);
    tree.start(file.as_raw_fd());
    return new Watch(new Endpoint(move(file)), move(tree));
}

export function watchNext(source: Watch): WatchRecord | null { return source.poll(); }
