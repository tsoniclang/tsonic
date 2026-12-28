import {
    canonicalize, create_dir, create_dir_all, File, FileTimes, Metadata, metadata, OpenOptions,
    read_dir, read_link, remove_file, set_permissions, symlink_metadata
} from "std::fs";
import { copy as transfer } from "std::io";
import { symlink } from "std::os::unix::fs";
import { absolute, PathBuf } from "std::path";
import { CopyPolicy } from "common:fs/types";
import { identical, missing } from "./metadata";

function path(text: string): PathBuf {
    let result = new PathBuf();
    result.push(text);
    return move(result);
}

function inspect(name: PathBuf, follow: boolean): Metadata | null {
    try {
        return follow ? metadata(name) : symlink_metadata(name);
    } catch (error) {
        if (missing(error)) return null;
        throw move(error);
    }
}

function times(file: File, info: Metadata): void {
    const stamps = new FileTimes().set_accessed(info.accessed()).set_modified(info.modified());
    file.set_times(move(stamps));
}

function write(source: PathBuf, target: PathBuf, policy: CopyPolicy | null): void {
    let input = File.open(source);
    const info = input.metadata();
    if (info.is_dir()) throw new Error("Cannot copy a directory as a file");
    let options = new OpenOptions();
    options.write(true);
    if (policy === null) options.create(true);
    else options.create_new(true);
    let output = options.open(target);
    if (identical(info, output.metadata())) throw new Error("Cannot copy a file onto itself");
    output.set_len(0);
    transfer(input, output);
    if (policy !== null) {
        if (policy.timestamps) times(output, info);
        output.set_permissions(info.permissions());
    }
}

export function contents(source: string, target: string): void {
    write(path(source), path(target), null);
}

class Entry {
    readonly source: PathBuf;
    readonly target: PathBuf;

    constructor(source: owned<PathBuf>, target: owned<PathBuf>) {
        this.source = move(source);
        this.target = move(target);
    }
}

class Finish {
    readonly name: PathBuf;
    readonly original: Metadata;
    readonly created: boolean;

    constructor(name: owned<PathBuf>, original: owned<Metadata>, created: boolean) {
        this.name = move(name);
        this.original = move(original);
        this.created = created;
    }

    apply(policy: CopyPolicy): void {
        if (policy.timestamps) times(File.open(this.name), this.original);
        if (this.created) set_permissions(this.name, this.original.permissions());
    }
}

function outside(source: Metadata, target: PathBuf): void {
    let ancestor = absolute(target);
    while (inspect(ancestor, true) === null) {
        if (!ancestor.pop()) throw new Error("Cannot locate the destination parent");
    }
    let real = canonicalize(ancestor);
    while (true) {
        if (identical(source, metadata(real))) throw new Error("Cannot copy into the source");
        if (!real.pop()) return;
    }
}

function copyLink(entry: Entry, verbatim: boolean): void {
    const stored = read_link(entry.source);
    if (verbatim || stored.is_absolute()) {
        symlink(stored, entry.target);
        return;
    }
    const parent = entry.source.parent();
    if (parent === null) throw new Error("Missing link parent");
    symlink(absolute(parent.join(stored)), entry.target);
}

function leaf(entry: Entry, info: Metadata, existing: Metadata | null, policy: CopyPolicy): void {
    if (!info.is_symlink() && !info.is_file()) throw new Error("Expected a file or symbolic link");
    if (existing !== null) {
        if (existing.is_dir()) throw new Error("Cannot replace a directory with a file");
        if (!policy.force) {
            if (policy.errorOnExist) throw new Error("Destination exists");
            return;
        }
        remove_file(entry.target);
    }
    if (info.is_symlink()) copyLink(entry, policy.links.verbatim);
    else write(entry.source, entry.target, policy);
}

function descend(entry: Entry, info: owned<Metadata>, existing: Metadata | null,
    work: mut<(Entry | Finish)[]>): void {
    for (const ancestor of work) {
        if (is<Finish>(ancestor) && identical(ancestor.original, info)) {
            throw new Error("Cycle while following a directory link");
        }
    }
    if (existing === null) create_dir(entry.target);
    else if (!existing.is_dir()) throw new Error("Cannot replace a file with a directory");
    work.add(new Finish(entry.target.to_path_buf(), move(info), existing === null));
    let children: Entry[] = [];
    for (const item of read_dir(entry.source)) {
        children.add(new Entry(item.path(), entry.target.join(item.file_name())));
    }
    while (children.count > 0) {
        const child = children.pop();
        if (child !== null) work.add(move(child));
    }
}

export function tree(from: string, to: string, policy: CopyPolicy): void {
    let work: (Entry | Finish)[] = [new Entry(path(from), path(to))];
    let destination: Metadata | null = null;
    while (work.count > 0) {
        const entry = work.pop();
        if (entry === null) break;
        if (is<Finish>(entry)) {
            entry.apply(policy);
            continue;
        }
        const info = policy.links.follow ? metadata(entry.source) : symlink_metadata(entry.source);
        const existing = inspect(entry.target, false);
        if (existing !== null && (identical(info, existing) ||
            (policy.links.follow && identical(symlink_metadata(entry.source), existing)))) {
            throw new Error("Source and destination coincide");
        }
        if (info.is_dir()) {
            if (!policy.recursive) throw new Error("Directory copy requires recursion");
            if (destination !== null) outside(destination, entry.source);
            outside(info, entry.target);
        }
        if (work.count === 0) {
            const parent = entry.target.parent();
            if (parent !== null) create_dir_all(parent);
        }
        if (info.is_dir()) {
            descend(entry, move(info), existing, work);
            if (destination === null) destination = metadata(entry.target);
        } else leaf(entry, info, existing, policy);
    }
}
