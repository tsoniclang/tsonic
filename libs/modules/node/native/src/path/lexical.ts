import {
    Position,
    byteCount,
    end as textEnd,
    endsWith,
    findLast,
    isEmpty,
    join,
    slice,
    split,
    start as textStart,
    startsWith,
} from "common:text";
// What the rules of both kinds of path share.
import { ParsedPath } from "./parts";

// The extension of a last part, with its point.
export function extensionOf(name: string): string {
    if (name === "..") {
        return "";
    }
    const dot = name.findLast(".");
    if (dot === null || dot.compare(name.textStart()) === 0) {
        return "";
    }
    return name.slice(dot);
}

// The text a ParsedPath formats to, with the separator of one path syntax.
export function formatted(path: ParsedPath, separator: string): string {
    const dir = path.dir.isEmpty() ? path.root : path.dir;
    let base = path.base;
    if (base.isEmpty()) {
        let ext = path.ext;
        if (!ext.isEmpty() && !ext.startsWith(".")) {
            ext = "." + ext;
        }
        base = path.name + ext;
    }
    if (dir.isEmpty()) {
        return base;
    }
    if (dir === path.root) {
        return dir + base;
    }
    return dir + separator + base;
}

// Keep complete components in the platform's own text representation.
export function reduced(path: string, above: boolean, rooted: boolean, trailing: boolean): string {
    let kept: string[] = [];
    for (const part of path.split("/")) {
        if (part.isEmpty() || part === ".") {
            continue;
        }
        if (part === "..") {
            if (kept.len() !== 0 && kept[kept.len() - 1] !== "..") {
                kept.pop();
                continue;
            }
            if (!above) {
                continue;
            }
        }
        kept.push(part);
    }
    const root = rooted ? "/" : "";
    if (kept.len() === 0) {
        return root;
    }
    const joined = kept.join("/");
    return root + joined + (trailing ? "/" : "");
}

// Node keeps trailing separators when a longer suffix matches the whole component.
export function withoutSuffix(path: string, start: Position, end: Position, suffix: string): string {
    const name = path.slice(start, end);
    if (suffix.isEmpty()) {
        return name;
    }
    if (suffix === path) {
        return "";
    }
    if (name === suffix) {
        return name;
    }
    if (name.endsWith(suffix)) {
        return name.slice(name.textStart(), name.findLast(suffix) ?? name.textEnd());
    }
    if (suffix.endsWith(name) && suffix.byteCount() <= path.byteCount()) {
        return path.slice(start);
    }
    return name;
}
