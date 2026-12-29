// The part of `node:path` that the command uses, for paths with "/".
import { cwd } from "./process";

// Where the last part begins, after "/", or the start.
function last(path: string): Position {
    const slash = path.findLast("/");
    return slash === null ? path.start : (slash.next() ?? path.end);
}

function reduced(path: string): string {
    const absolute = path.startsWith("/");
    let kept: string[] = [];
    for (const part of path.split("/")) {
        if (part.isEmpty || part === ".") {
            continue;
        }
        if (part !== "..") {
            kept.add(part);
        } else if (kept.len() > 0 && kept[kept.len() - 1] !== "..") {
            kept.pop();
        } else if (!absolute) {
            kept.add("..");
        }
    }
    const text = kept.join("/");
    return absolute ? "/" + text : text.isEmpty ? "." : text;
}

function parts(path: string): string[] {
    const whole = isAbsolute(path) ? path : join(cwd(), path);
    let found: string[] = [];
    for (const part of reduced(whole).split("/")) {
        if (!part.isEmpty) {
            found.add(part);
        }
    }
    return move(found);
}

export function basename(path: string): string {
    return path.slice(last(path));
}
export function isAbsolute(path: string): boolean {
    return path.startsWith("/");
}

export function dirname(path: string): string {
    const slash = path.findLast("/");
    return slash === null ? "." : slash === path.start ? "/" : path.slice(path.start, slash);
}

export function join(a: string, b: string): string {
    return reduced(a.isEmpty ? b : b.isEmpty ? a : `${a}/${b}`);
}
export function join(a: string, b: string, c: string): string {
    return join(join(a, b), c);
}
export function join(a: string, b: string, c: string, d: string): string {
    return join(join(a, b, c), d);
}

export function relative(from: string, to: string): string {
    const left = parts(from);
    const right = parts(to);
    let shared: uint32 = 0;
    while (shared < left.len() && shared < right.len() && left[shared] === right[shared]) {
        shared += 1;
    }
    let result: string[] = [];
    for (let index = shared; index < left.len(); index += 1) {
        result.push("..");
    }
    for (let index = shared; index < right.len(); index += 1) {
        result.push(right[index]);
    }
    return result.join("/");
}
