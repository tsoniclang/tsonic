// The files that a target makes. Nothing is written here.
import { cleaned, staysInside } from "../settings/paths";

export class CopiedFile {
    readonly from: string;
    constructor(from: string) { this.from = from; }
}

export type Contents = string | uint8[] | CopiedFile;

// Something that a target cannot build. Without a module it is about the whole package.
export class Refusal {
    readonly instance: string;
    readonly module: string | null;
    readonly start: uint32;
    readonly code: string;
    readonly sentence: string;

    constructor(instance: string, module: string | null, start: uint32, code: string, sentence: string) {
        this.instance = instance;
        this.module = module;
        this.start = start;
        this.code = code;
        this.sentence = sentence;
    }
}

export class Output {
    files: Map<string, Contents>;
    refusals: Refusal[];
    // What to do after the build.
    lines: string[];

    constructor() {
        this.files = new Map<string, Contents>();
        this.refusals = [];
        this.lines = [];
    }

    text(this: mut<Output>, path: string, content: string): void { this.add(path, content); }
    bytes(this: mut<Output>, path: string, content: owned<uint8[]>): void { this.add(path, move(content)); }
    // A file that belongs to the backend.
    copy(this: mut<Output>, path: string, from: string): void { this.add(path, new CopiedFile(from)); }
    refuse(this: mut<Output>, code: string, sentence: string): void { this.refusals.add(new Refusal("", null, 0, code, sentence)); }

    // `start` is an offset in the source of the module.
    refuseAt(this: mut<Output>, instance: string, module: string, start: uint32, code: string, sentence: string): void {
        this.refusals.add(new Refusal(instance, module, start, code, sentence));
    }

    next(this: mut<Output>, line: string): void { this.lines.add(line); }

    private add(this: mut<Output>, path: string, content: owned<Contents>): void {
        const right = staysInside(path) && cleaned(path) === path && !path.isEmpty && path !== marker;
        if (!right || this.files.has(path)) throw new Error(`The target gave a wrong or double path for a file: ${path}`);
        this.files.set(path, move(content));
    }
}

// The file that marks a folder as the output of a build.
export const marker = ".tsonic";
