import { attr, native } from "lang:attributes";
// The part of `node:fs` that the command uses. Only for the test in which the command compiles itself.
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function mode(path: string, follow: boolean): uint32;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function size(path: string): int64;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
declare function there(path: string): boolean;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function bytes(path: string): uint8[];
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    content: native({ escapes: "no" }),
});
declare function fill(path: string, content: Slice<uint8>): void;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function write(path: string, content: string): void;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function names(path: string): string[];
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function real(path: string): string;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function make(path: string, parents: boolean): void;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function replace(from: string, to: string): void;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function link(target: string, path: string): void;
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }));
declare function remove(path: string): void;

export class MakeDirectoryOptions {
    recursive: boolean | null;

    constructor() {
        this.recursive = null;
    }
}

export class RmOptions {
    force: boolean | null;
    recursive: boolean | null;

    constructor() {
        this.force = null;
        this.recursive = null;
    }
}

export class Stats {
    readonly size: int64;
    private readonly mode: uint32;

    constructor(size: int64, mode: uint32) {
        this.size = size;
        this.mode = mode;
    }

    isFile(): boolean {
        return (this.mode & 0o170000) === 0o100000;
    }
    isDirectory(): boolean {
        return (this.mode & 0o170000) === 0o040000;
    }
    isSymbolicLink(): boolean {
        return (this.mode & 0o170000) === 0o120000;
    }
}

export function existsSync(path: string): boolean {
    return there(path);
}
export function statSync(path: string): Stats {
    return new Stats(size(path), mode(path, true));
}
export function lstatSync(path: string): Stats {
    return new Stats(0, mode(path, false));
}
export function readFileSync(path: string): uint8[] {
    return bytes(path);
}

export function readFileSync(path: string, encoding: string): string {
    const text = string.fromBytes(bytes(path));
    if (text === null) {
        throw new Error(`${path} is not in ${encoding}`);
    }
    return text;
}

export function readdirSync(path: string): string[] {
    return names(path);
}
export function realpathSync(path: string): string {
    return real(path);
}
export function writeFileSync(path: string, data: string): void {
    write(path, data);
}
export function writeFileSync(path: string, data: Slice<uint8>): void {
    fill(path, data);
}
export function copyFileSync(from: string, to: string): void {
    fill(to, bytes(from));
}
export function renameSync(from: string, to: string): void {
    replace(from, to);
}
export function symlinkSync(target: string, path: string): void {
    link(target, path);
}
export function mkdirSync(path: string): void {
    make(path, false);
}
export function mkdirSync(path: string, options: MakeDirectoryOptions): void {
    make(path, options.recursive ?? false);
}

export function rmSync(path: string, options: RmOptions): void {
    const force = options.force ?? false;
    if (force && !there(path)) {
        return;
    }
    remove(path);
}
