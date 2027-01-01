// The files that a target makes. Nothing is written here.
import { Refusal, SourceSite } from "@program/rows/program";
import { Archives } from "../package/archives";
import { cleaned, joined, staysInside } from "../settings/paths";

export class CopiedFile {
    readonly from: string;
    constructor(from: owned<string>) {
        this.from = from;
    }
}

// A link to the folder with the native files of a package.
export class LinkedFolder {
    readonly instance: string;
    constructor(instance: owned<string>) {
        this.instance = instance;
    }
}

export type Contents = string | uint8[] | CopiedFile | LinkedFolder;

export class Output {
    private archives: Archives;
    files: Map<string, Contents>;
    // The folders of the files.
    private folders: Set<string>;
    refusals: Refusal[];
    // An internal failure of the target stops the build before any file is written.
    failure: string | null;
    // All inputs in first-use order. Distinct paths can lead to the same file.
    used: Set<string>;
    // Notices after a successful check.
    notices: string[];
    // What to do after the build.
    lines: string[];

    constructor(archives: owned<Archives>) {
        this.archives = move(archives);
        this.files = new Map<string, Contents>();
        this.folders = new Set<string>();
        this.refusals = [];
        this.failure = null;
        this.used = new Set<string>();
        this.notices = [];
        this.lines = [];
    }

    archive(this: mut<Output>, instance: string, key: string, system: string, symbol: string): string | null {
        try {
            return this.archives.resolve(instance, key, system, symbol, this.used);
        } catch (error) {
            this.refuse("FILE06", `${instance} ${key} ${system} ${symbol}: ${error.message}`);
            return null;
        }
    }

    text(this: mut<Output>, path: owned<string>, content: owned<string>): void {
        this.add(path, content);
    }
    bytes(this: mut<Output>, path: owned<string>, content: owned<uint8[]>): void {
        this.add(path, move(content));
    }
    // A file that belongs to the backend.
    copy(this: mut<Output>, path: owned<string>, from: owned<string>): void {
        this.add(path, new CopiedFile(from));
        this.uses(from);
    }
    // The native files of a package stay where they are, and the output refers to their folder. Nothing can be written below the link.
    link(this: mut<Output>, path: owned<string>, instance: owned<string>): void {
        this.add(path, new LinkedFolder(instance));
    }
    // An input of the build, so that replacing the output does not remove it.
    uses(this: mut<Output>, path: owned<string>): void {
        this.used.insert(path);
    }
    fail(this: mut<Output>, message: owned<string>): void {
        this.failure = message;
    }
    refuse(this: mut<Output>, code: owned<string>, sentence: owned<string>): void {
        this.refusals.push(new Refusal(code, sentence, null));
    }

    // An offset-only refusal names an empty range at that offset.
    refuseAt(
        this: mut<Output>,
        instance: owned<string>,
        module: owned<string>,
        start: uint32,
        code: owned<string>,
        sentence: owned<string>,
    ): void {
        this.refusals.push(new Refusal(code, sentence, new SourceSite(instance, module, start, start)));
    }

    notice(this: mut<Output>, line: owned<string>): void {
        this.notices.push(line);
    }

    next(this: mut<Output>, line: owned<string>): void {
        this.lines.push(line);
    }

    private add(this: mut<Output>, path: owned<string>, content: owned<Contents>): void {
        const right = staysInside(path) && cleaned(path) === path && !path.isEmpty() && path !== marker;
        if (!right || !this.enter(path)) {
            throw new Error(`The target gave a wrong or double path for a file: ${path}`);
        }
        this.files.set(path, move(content));
    }

    // Whether nothing else has this path, and no folder of it is a file or a link.
    private enter(this: mut<Output>, path: string): boolean {
        if (this.files.containsKey(path) || this.folders.contains(path)) {
            return false;
        }
        let parts = path.split("/");
        parts.pop();
        let folder = "";
        for (const part of parts) {
            folder = joined(folder, part);
            if (this.files.containsKey(folder)) {
                return false;
            }
            this.folders.insert(folder);
        }
        return true;
    }
}

// The file that marks a folder as the output of a build.
export const marker = ".tsonic";
