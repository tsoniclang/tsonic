// The documents of Mojo packages for the reader: from the store beside the installed packages, else from `mojo doc`.
// Design: part 6 section 3, and "Reusing native inspection documents" of the shared writers.md.
import { existsSync, readdirEntriesSync } from "node:fs";
import { basename, dirname, join as joinPath } from "node:path";
import { environment } from "node:process";
import { createHash } from "node:crypto";
import { Place } from "@command/store/place";
import { Files, Store } from "@command/store/store";
import { Documents } from "../reader/document";
import { pinned } from "../reader/standard";
import { contentOf, documentation, runtime, searched } from "../reader/tool";

function digest(data: uint8[]): string {
    let hash = createHash("sha256");
    hash.update(data);
    return hash.digest("hex");
}

// The contents decide alone. The files are few and small, so no state is kept.
class Computer implements Files {
    constructor() {}

    states(paths: string[]): string[] {
        let result: string[] = [];
        for (const path of paths) {
            result.push("");
        }
        return move(result);
    }
    digests(paths: string[]): string[] {
        let result: string[] = [];
        for (const path of paths) {
            result.push(existsSync(path) ? contentOf(path) : "absent");
        }
        return move(result);
    }
    digest(data: uint8[]): string {
        return digest(data);
    }

    variable(name: string): string | null {
        return environment().get(name);
    }
}

const configuration = "modular.cfg";

function mojoFile(name: string): boolean {
    return (
        name.endsWith(".mojo") || name.endsWith(".\u{1f525}") || name.endsWith(".mojoc") || name.endsWith(".mojopkg")
    );
}

function isPackage(folder: string): boolean {
    return existsSync(joinPath(folder, "__init__.mojo")) || existsSync(joinPath(folder, "__init__.\u{1f525}"));
}

// Every Mojo file of a package, or of what an import can find in a folder of a search path. Another order of the names
// makes only another question.
function below(folder: string, files: mut<string[]>): void {
    for (const entry of readdirEntriesSync(folder)) {
        const path = joinPath(folder, entry.name);
        if (mojoFile(entry.name)) {
            files.push(path);
        } else if (!entry.isFile() && isPackage(path)) {
            below(path, files);
        }
    }
}

/** Finds a document in the store or has it printed. */
export class Inspections implements Documents {
    private readonly folder: string;
    private readonly beside: string;
    private readonly store: Store;
    // Everything that is the same for all documents of one command. Null if the installation of Mojo is not known.
    private readonly installation: string | null;

    constructor(folder: string) {
        this.folder = folder;
        this.beside = runtime();
        this.store = new Store(new Computer(), folder);
        this.installation = installation(folder, this.beside);
    }

    printed(this: mut<Inspections>, path: string, root: string): string {
        const beside = root.isEmpty() ? "" : this.beside;
        const known = this.installation;
        if (known === null) {
            return documentation(this.folder, path, beside);
        }
        let files: string[] = [path];
        if (!root.isEmpty()) {
            below(root, files);
        }
        // A file that appears or goes away changes the question.
        const question = ["mojo doc", pinned, known, this.folder, path, beside, ...files].join("\n");
        const variant = this.store.digest([this.folder, path, beside].join("\n"));
        const place = new Place("mojo", basename(path), pinned, variant);
        const content = this.store.find(place, question);
        const text = content === null ? null : fromBytes(content);
        if (text !== null) {
            return text;
        }
        const before = this.store.record(files, []);
        const made = documentation(this.folder, path, beside);
        const after = this.store.record(files, []);
        const now = installation(this.folder, this.beside);
        if (before.same(after) && now !== null && now === known) {
            this.store.keep(place, question, after, [pinned], made.toBytes());
        }
        return made;
    }
}

// The installed packages, the program, the files that an import can reach, and the settings of Mojo with their contents.
function installation(folder: string, beside: string): string | null {
    const searches = searched(folder);
    if (searches.len() === 0) {
        return null;
    }
    const root = dirname(dirname(searches[0]));
    const program = joinPath(root, "bin/mojo");
    if (!existsSync(program)) {
        return null;
    }
    let files: string[] = [program, joinPath(root, "conda-meta")];
    for (const search of [...searches, beside, folder]) {
        if (existsSync(search)) {
            below(search, files);
        }
    }
    const variables = environment();
    const home = variables.get("HOME") ?? "";
    for (const place of [joinPath(home, ".config/modular"), joinPath(home, ".modular"), "/opt/modular"]) {
        files.push(joinPath(place, configuration));
    }
    let lines: string[] = [];
    for (const path of files) {
        lines.push(path + " " + (existsSync(path) ? contentOf(path) : "absent"));
    }
    const names = variables.names();
    for (const name of names) {
        if (name.startsWith("MODULAR") || name.startsWith("MOJO")) {
            lines.push(name + "=" + (variables.get(name) ?? ""));
        }
    }
    return digest(lines.join("\n").toBytes());
}
