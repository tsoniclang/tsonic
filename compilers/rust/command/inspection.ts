// The documents of native crates for the reader: from the store beside the installed packages, else from Rustdoc.
// Design: part 6 section 3, and "Reusing native inspection documents" of the shared writers.md.
import { Cell } from "common:cell";
import { digest as hash } from "common:hash/digest";
import { readFileSync, readdirEntriesSync, realpathSync } from "node:fs";
import { join as joinPath, relative, resolve } from "node:path";
import { isFolder } from "@command/package/sources";
import { Place } from "@command/store/place";
import { Files, Inputs, Store } from "@command/store/store";
import { jsonOf } from "../reader/json";
import { Crate } from "../reader/links";
import { Documents, Inspected, Origin } from "../reader/loaded";
import { document, entry, inspectedFrom } from "./documents";
import { contents, documentation, inputs, request, states, variable } from "../reader/tool";

function digest(data: uint8[]): string {
    const bytes = hash("sha256", data);
    const alphabet = "0123456789abcdef".toBytes();
    let digits: uint8[] = [];
    for (const byte of bytes) {
        digits.push(alphabet[uint32(byte >> 4)]);
        digits.push(alphabet[uint32(byte & 15)]);
    }
    const value = fromBytes(digits);
    if (value === null) {
        throw new Error("Invalid hexadecimal digest");
    }
    return value;
}

class Computer implements Files {
    private readonly cache: Cell<Map<string, string>>;

    constructor() {
        this.cache = new Cell<Map<string, string>>(new Map<string, string>());
    }

    states(paths: string[]): string[] {
        return states(paths);
    }
    digests(paths: string[]): string[] {
        const observed = states(paths);
        let known = this.cache.replace(new Map<string, string>());
        let result: string[] = [];
        for (let i: uint32 = 0; i < paths.len(); i += 1) {
            const state: borrow<string> = observed[i];
            if (state === "absent") {
                result.push(state);
            } else if (state.isEmpty()) {
                result.push(digest(contents(paths[i])));
            } else {
                const key = state + "\u0000" + paths[i];
                const saved = known.get(key);
                if (saved === null) {
                    const value = digest(contents(paths[i]));
                    known.set(key, value);
                    result.push(value);
                } else {
                    result.push(saved);
                }
            }
        }
        this.cache.set(move(known));
        return move(result);
    }
    digest(data: uint8[]): string {
        return digest(data);
    }
    variable(name: string): string | null {
        const found = variable(name);
        return found.len() === 0 ? null : found[0];
    }
}

// The question that a document answers, with everything that is known before a tool runs.
class Request {
    readonly question: string;
    readonly place: Place;
    readonly identity: string;
    readonly name: string;
    readonly version: string;
    /** The folder of the crate. Empty for a crate without a checksum of its own files. */
    readonly folder: string;
    /** The folder for relative names of source files. */
    readonly base: string;
    readonly lock: string;
    used: string[];
    readonly project: string;
    readonly alias: string;
    readonly producer: string;
    readonly modules: string[];

    constructor(
        rows: string[],
        project: owned<string>,
        alias: owned<string>,
        producer: owned<string>,
        modules: string[],
    ) {
        this.project = project;
        this.alias = alias;
        this.producer = producer;
        this.modules = [...modules];
        const count = parseUint32(rows[11]);
        if (count === null || count > rows.len() - 12) {
            throw new Error("Invalid Cargo settings count");
        }
        let question = rows[1];
        for (let i: uint32 = 0; i < count; i += 1) {
            const path: borrow<string> = rows[12 + i];
            question += "\n" + digest(path.toBytes()) + digest(contents(path));
        }
        this.question = question;
        this.place = new Place("rust", rows[2], rows[3], digest(rows[4].toBytes()));
        this.identity = rows[5];
        this.name = rows[6];
        this.version = rows[7];
        this.folder = rows[8];
        this.base = rows[9];
        this.lock = rows[10];
        this.used = [];
        for (let i: uint32 = 12 + count; i < rows.len(); i += 1) {
            this.used.push(rows[i]);
        }
    }
}

function textOf(path: string): string {
    const text = fromBytes(readFileSync(path));
    if (text === null) {
        throw new Error(path + " is not UTF-8");
    }
    return text;
}

function before(line: string, mark: string): string {
    return line.slice(line.start(), line.findLast(mark) ?? line.end());
}

// The text behind the first equals sign.
function assignmentValue(line: string): string {
    const at = line.find("=");
    return at === null ? "" : line.slice(line.after(at, "=") ?? line.end());
}

// The files and variables by which Cargo decides whether it compiles a crate again.
class Used {
    private files: Set<string>;
    private names: Set<string>;
    // Rustdoc works in this folder. Its files follow from the other inputs.
    private readonly work: string;
    checksum: string;
    archive: string;

    constructor(work: owned<string>) {
        this.files = new Set<string>();
        this.names = new Set<string>();
        this.work = work;
        this.checksum = "";
        this.archive = "";
    }

    private file(this: mut<Used>, path: string): void {
        if (!path.startsWith(this.work + "/")) {
            this.files.insert(path);
        }
    }

    // Each dependency has a line of its own that ends with a colon.
    private dependencies(this: mut<Used>, text: string, base: string): void {
        for (const line of text.split("\n")) {
            if (line.startsWith("# env-dep:")) {
                const name = line.split("=")[0].replaceAll("# env-dep:", "");
                // Cargo sets these from the manifest and the build folder.
                if (!name.startsWith("CARGO_") && name !== "OUT_DIR") {
                    this.names.insert(name);
                }
            } else if (line.endsWith(":")) {
                this.file(resolve(base, before(line, ":").replaceAll("\\ ", " ")));
            }
        }
    }

    // A build script that names nothing depends on every file of its package.
    private script(this: mut<Used>, output: string, folder: string): void {
        let named = false;
        for (const line of textOf(output).split("\n")) {
            const words = line.replaceAll("cargo::", "cargo:");
            if (words.startsWith("cargo:rerun-if-changed=")) {
                named = true;
                this.below(resolve(folder, assignmentValue(words)));
            } else if (words.startsWith("cargo:rerun-if-env-changed=")) {
                named = true;
                this.names.insert(assignmentValue(words));
            }
        }
        if (!named) {
            this.below(folder);
        }
    }

    // A path with everything in it. The names in a folder are an input too.
    private below(this: mut<Used>, path: string): void {
        this.file(path);
        if (!isFolder(path)) {
            return;
        }
        for (const entry of readdirEntriesSync(path)) {
            const skipped = entry.name === ".git" || entry.name === "target" || entry.name === "node_modules";
            if (entry.isDirectory() && !skipped) {
                this.below(joinPath(path, entry.name));
            } else if (!entry.isDirectory()) {
                this.file(joinPath(path, entry.name));
            }
        }
    }

    read(this: mut<Used>, rows: string[]): void {
        for (let i: uint32 = 1; i < rows.len(); i += 3) {
            const value: borrow<string> = rows[i + 1];
            const base: borrow<string> = rows[i + 2];
            const kind: borrow<string> = rows[i];
            if (kind === "file") {
                this.file(value);
            } else if (kind === "dependencies") {
                this.dependencies(value, base);
            } else if (kind === "products") {
                this.dependencies(textOf(value), base);
            } else if (kind === "script") {
                this.script(value, base);
            } else if (kind === "archive") {
                this.checksum = base;
                if (this.archive.isEmpty() && digest(contents(value)) === base) {
                    this.archive = value;
                    this.file(value);
                }
            } else {
                throw new Error("Unknown input " + kind);
            }
        }
    }

    record(store: Store): Inputs {
        let files: string[] = [];
        for (const file of this.files) {
            files.push(file);
        }
        let names: string[] = [];
        for (const name of this.names) {
            names.push(name);
        }
        return store.record(files, names);
    }
}

/** Finds a document in the store or has it made. */
export class Inspections implements Documents {
    private store: Store | null;

    constructor() {
        this.store = null;
    }

    /** The document of a package that the current request selects. The lock counts as one of its input files. */
    document(
        this: mut<Inspections>,
        folder: string,
        alias: string,
        producer: string,
        modules: string[],
    ): Inspected | string {
        const rows = request(folder, alias, producer, modules);
        if (!rows[0].isEmpty()) {
            return rows[0];
        }
        if (this.store === null) {
            this.store = new Store(new Computer(), folder);
        }
        const store: borrow<Store | null> = this.store;
        if (store === null) {
            throw new Error("Missing store");
        }
        const asked = new Request(rows, folder, alias, producer, modules);
        let found = known(store, asked);
        if (found === null) {
            const made = inspected(store, asked);
            if (is<string>(made)) {
                return made;
            }
            found = move(made);
        }
        if (!asked.lock.isEmpty()) {
            found.files.push(asked.lock);
        }
        return move(found);
    }
}

function known(store: Store, asked: Request): Inspected | null {
    const content = store.find(asked.place, asked.question);
    if (content === null) {
        return null;
    }
    try {
        return inspectedFrom(move(content), asked.identity, asked.base);
    } catch (error) {
        return null;
    }
}

// The checksum of the archive in a registry. Another crate has none, so its checksum covers its own input files. Null for a
// crate of the standard library.
function checksumOf(store: Store, asked: Request, registered: string, before: Inputs): string | null {
    if (!registered.isEmpty()) {
        return registered;
    }
    if (asked.folder.isEmpty()) {
        return null;
    }
    let lines: string[] = [];
    const prefix = asked.folder + "/";
    for (let i: uint32 = 0; i < before.paths.len(); i += 1) {
        const path: borrow<string> = before.paths[i];
        if (path.startsWith(prefix)) {
            lines.push(relative(asked.folder, path) + " " + before.digests[i]);
        }
    }
    return store.digest(lines.join("\n"));
}

// Check the digest that will actually be stored, even if the file changed since selection.
function matchesArchive(used: Used, before: Inputs): boolean {
    for (let i: uint32 = 0; i < before.paths.len(); i += 1) {
        if (before.paths[i] === used.archive) {
            return before.digests[i] === used.checksum;
        }
    }
    return false;
}

function inspected(store: Store, asked: Request): Inspected | string {
    const sources = inputs(asked.project, asked.alias, asked.producer, asked.modules);
    if (!sources[0].isEmpty()) {
        return sources[0];
    }
    let used = new Used(joinPath(realpathSync(asked.project), "target/tsonic/read"));
    used.read(sources);
    const before = used.record(store);
    if (!used.checksum.isEmpty() && !matchesArchive(used, before)) {
        return "No cached archive matches Cargo.lock for " + asked.name + "-" + asked.version + ".crate";
    }
    const rows = documentation(asked.project, asked.alias, asked.producer, asked.modules);
    if (!rows[0].isEmpty()) {
        return rows[0];
    }
    // The next command would trust these contents, so they have to be those that the tool has read.
    const after = store.record(before.paths, before.variables);
    if (!before.same(after)) {
        return "Dependency inputs changed during documentation inspection";
    }
    const json = jsonOf(rows, 1, true);
    const content = digest(document(json));
    const crate = asked.name.isEmpty()
        ? null
        : new Crate(asked.name, asked.version, checksumOf(store, asked, used.checksum, before) ?? content);
    const origin = new Origin(asked.identity, crate, asked.base);
    const found = new Inspected(move(origin), [...before.paths], content, move(json));
    store.keep(asked.place, asked.question, after, asked.used, entry(found));
    return move(found);
}
