import {
    after,
    previous,
    code,
    contains,
    end as textEnd,
    isEmpty,
    slice,
    split,
    start as textStart,
    startsWith,
} from "common:text";
import { hostFailure } from "common:host-failure";
import { NotDirectory, NotFound, PermissionDenied } from "common:failure";
import { join, matchesGlob } from "../path";

function excluded(name: string, patterns: string[] | null): boolean {
    if (patterns !== null) {
        for (const pattern of patterns) {
            if (matchesGlob(name, pattern)) {
                return true;
            }
        }
    }
    return false;
}

// Paths queued here are relative to the root of the operation.
export class Walk {
    private readonly root: string;
    private readonly recursive: boolean;
    private readonly pattern: string | null;
    private readonly depth: uint32;
    private readonly foldersOnly: boolean;
    private pending: string[];

    constructor(root: owned<string>, recursive: boolean) {
        this.root = root;
        this.recursive = recursive;
        this.pattern = null;
        this.depth = 0;
        this.foldersOnly = false;
        this.pending = [""];
    }

    constructor(root: owned<string>, pattern: string, exclude: string[] | null) {
        this.root = root;
        this.recursive = pattern.contains("**");
        const start = pattern.after(pattern.textStart(), "./") ?? pattern.textStart();
        let end = pattern.textEnd();
        while (end.compare(start) !== 0) {
            const before = pattern.previous(end) ?? start;
            if ((pattern.code(before) ?? 0) !== char("/").code) {
                break;
            }
            end = before;
        }
        this.foldersOnly = end.compare(pattern.textEnd()) !== 0;
        const expression = pattern.slice(start, end);
        this.pattern = expression;
        const parts = expression.split("/");
        let prefix = pattern.startsWith("/") ? "/" : "";
        let skip = false;
        for (let index: uint32 = 0; index + 1 < parts.len(); index += 1) {
            const part = parts[index];
            if (
                part.contains("*") ||
                part.contains("?") ||
                part.contains("[") ||
                part.contains("{") ||
                part.contains("(")
            ) {
                break;
            }
            if (!part.isEmpty()) {
                prefix = join(prefix, part);
            }
            if (excluded(prefix, exclude)) {
                skip = true;
                break;
            }
        }
        this.depth = parts.len();
        this.pending = [];
        if (!skip) {
            this.pending.push(prefix);
        }
    }

    next(this: mut<Walk>): string | null {
        if (this.pending.len() === 0) {
            return null;
        }
        return this.pending.remove(this.pending.len() - 1);
    }

    path(parent: string): string {
        if (parent.isEmpty()) {
            return this.root;
        }
        return parent.startsWith("/") ? parent : join(this.root, parent);
    }

    rootMatch(parent: string): boolean {
        const pattern = this.pattern;
        if (pattern === null) {
            return false;
        }
        return (parent.isEmpty() && pattern === "**") || pattern === parent + "/**";
    }

    matches(name: string): boolean {
        const pattern = this.pattern;
        if (pattern === null) {
            return true;
        }
        return matchesGlob(name, pattern);
    }

    ignore(error: Error): boolean {
        if (this.pattern === null) {
            return false;
        }
        const detail = hostFailure(error);
        return (
            detail !== null &&
            (is<NotFound>(detail.kind) || is<NotDirectory>(detail.kind) || is<PermissionDenied>(detail.kind))
        );
    }

    include(this: mut<Walk>, parent: string, name: string, kind: uint8, exclude: string[] | null): string | null {
        const relative = parent.isEmpty() || parent === "." ? name : parent === "/" ? "/" + name : parent + "/" + name;
        if ((this.foldersOnly && kind !== 4) || excluded(relative, exclude)) {
            return null;
        }
        if (kind === 4 && (this.recursive || relative.split("/").len() < this.depth)) {
            if (this.pattern === null || !name.startsWith(".") || this.pattern.contains("/.")) {
                this.pending.push(relative);
            }
        }
        return this.matches(relative) ? relative : null;
    }
}
