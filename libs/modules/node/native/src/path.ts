import {
    previous,
    next,
    code,
    Position,
    end as textEnd,
    endsWith,
    findLast,
    isEmpty,
    join as textJoin,
    slice,
    split,
    start as textStart,
    startsWith,
} from "common:text";
// The rules of Node for paths with "/". Nothing here reads the file system or depends on a platform.
import { ParsedPath } from "./path/parts";
import { extensionOf, formatted, reduced, withoutSuffix } from "./path/lexical";
import { matchesGlobFor } from "./path/glob";
import { workingFolder as cwd } from "./system/context";

export { ParsedPath } from "./path/parts";

export function basename(path: string): string {
    return basename(path, "");
}

export function basename(path: string, suffix: string): string {
    const end = trimmed(path);
    return withoutSuffix(path, partStart(path, end), end, suffix);
}

export function delimiter(): string {
    return ":";
}

export function dirname(path: string): string {
    if (path.isEmpty()) {
        return ".";
    }
    const absolute = path.startsWith("/");
    // The separator in front of the last part. The first character is never that one.
    const before = path.previous(partStart(path, trimmed(path)));
    if (before === null || before.compare(path.textStart()) === 0) {
        return absolute ? "/" : ".";
    }
    if (absolute && (path.next(path.textStart()) ?? path.textStart()).compare(before) === 0) {
        return "//";
    }
    return path.slice(path.textStart(), before);
}

export function extname(path: string): string {
    return extensionOf(basename(path));
}

export function format(path: ParsedPath): string {
    return formatted(path, "/");
}

export function isAbsolute(path: string): boolean {
    return path.startsWith("/");
}

export function join(...parts: Slice<string>): string {
    let used: string[] = [];
    for (const input of parts) {
        if (!input.isEmpty()) {
            used.push(input);
        }
    }
    if (used.len() === 0) {
        return ".";
    }
    return normalize(used.textJoin("/"));
}

export function matchesGlob(path: string, pattern: string): boolean {
    return matchesGlobFor(path, pattern, false);
}

export function normalize(path: string): string {
    if (path.isEmpty()) {
        return ".";
    }
    const absolute = path.startsWith("/");
    const trailing = path.endsWith("/");
    const result = reduced(path, !absolute, absolute, trailing);
    if (result.isEmpty()) {
        return trailing ? "./" : ".";
    }
    return result;
}

export function parse(path: string): ParsedPath {
    if (path.isEmpty()) {
        return new ParsedPath("", "", "", "", "");
    }
    const absolute = path.startsWith("/");
    const root = absolute ? "/" : "";
    const end = trimmed(path);
    if (end.compare(path.textStart()) === 0) {
        return new ParsedPath(root, absolute ? "/" : "", "", "", "");
    }
    const start = partStart(path, end);
    const base = path.slice(start, end);
    // Node's POSIX parser counts the root slash when testing for a bare "..".
    const ext =
        absolute && start.compare(path.next(path.textStart()) ?? path.textEnd()) === 0 && base === ".."
            ? "."
            : extensionOf(base);
    let name = base;
    if (!ext.isEmpty()) {
        const dot = base.findLast(".");
        if (dot !== null) {
            name = base.slice(base.textStart(), dot);
        }
    }
    let dir = "";
    if (start.compare(path.textStart()) !== 0) {
        const before = path.previous(start);
        if (before !== null) {
            if (before.compare(path.textStart()) === 0) {
                dir = absolute ? "/" : "";
            } else {
                dir = path.slice(path.textStart(), before);
            }
        }
    } else if (absolute) {
        dir = "/";
    }
    return new ParsedPath(root, dir, base, ext, name);
}

export function relative(from: string, to: string): string {
    const source = resolve(from);
    const target = resolve(to);
    if (source === target) {
        return "";
    }
    const left = parts(source);
    const right = parts(target);
    let shared: uint32 = 0;
    while (shared < left.len() && shared < right.len() && left[shared] === right[shared]) {
        shared += 1;
    }
    let result: string[] = [];
    for (let i: uint32 = shared; i < left.len(); i += 1) {
        result.push("..");
    }
    for (let i: uint32 = shared; i < right.len(); i += 1) {
        result.push(right[i]);
    }
    return result.textJoin("/");
}

export function resolve(...parts: Slice<string>): string {
    return resolveAll(parts);
}

export function sep(): string {
    return "/";
}

export function toNamespacedPath(path: string): string {
    return path;
}

// Where the part that ends at `end` begins.
function partStart(path: string, end: Position): Position {
    let place = end;
    while (true) {
        const before = path.previous(place);
        if (before === null || (path.code(before) ?? 0) === char("/").code) {
            return place;
        }
        place = before;
    }
}

function parts(path: string): string[] {
    let found: string[] = [];
    for (const part of path.split("/")) {
        if (!part.isEmpty()) {
            found.push(part);
        }
    }
    return move(found);
}

function resolveAll(inputs: Slice<string>): string {
    let result = "";
    let absolute = false;
    let index = inputs.len();
    while (index > 0 && !absolute) {
        index -= 1;
        const input: borrow<string> = inputs[index];
        if (input.isEmpty()) {
            continue;
        }
        result = input + "/" + result;
        absolute = input.startsWith("/");
    }
    if (!absolute) {
        result = cwd() + "/" + result;
    }
    return reduced(result, false, true, false);
}

// The place behind the last character that is not a "/".
function trimmed(path: string): Position {
    let place = path.textEnd();
    while (true) {
        const before = path.previous(place);
        if (before === null || (path.code(before) ?? 0) !== char("/").code) {
            return place;
        }
        place = before;
    }
}
