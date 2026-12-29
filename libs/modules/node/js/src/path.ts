import {
    basename as nodeBasename,
    delimiter as nodeDelimiter,
    dirname as nodeDirname,
    extname as nodeExtname,
    format as nodeFormat,
    isAbsolute as nodeIsAbsolute,
    join as nodeJoin,
    matchesGlob as nodeMatchesGlob,
    normalize as nodeNormalize,
    parse as nodeParse,
    relative as nodeRelative,
    resolve as nodeResolve,
    sep as nodeSep,
    toNamespacedPath as nodeToNamespacedPath,
} from "path";
import { ParsedPath } from "./path/parts";
import { fromNode, toNode } from "./path/parsed";

export { ParsedPath } from "./path/parts";

export function basename(path: string): string {
    return nodeBasename(path);
}

export function basename(path: string, suffix: string): string {
    return nodeBasename(path, suffix);
}

export function delimiter(): string {
    return nodeDelimiter();
}

export function dirname(path: string): string {
    return nodeDirname(path);
}

export function extname(path: string): string {
    return nodeExtname(path);
}

export function format(path: ParsedPath): string {
    return nodeFormat(toNode(path));
}

export function isAbsolute(path: string): boolean {
    return nodeIsAbsolute(path);
}

export function join(...parts: Slice<string>): string {
    return nodeJoin(...parts);
}

export function matchesGlob(path: string, pattern: string): boolean {
    return nodeMatchesGlob(path, pattern);
}

export function normalize(path: string): string {
    return nodeNormalize(path);
}

export function parse(path: string): ParsedPath {
    return fromNode(nodeParse(path));
}

export function relative(from: string, to: string): string {
    return nodeRelative(from, to);
}

export function resolve(...parts: Slice<string>): string {
    return nodeResolve(...parts);
}

export function sep(): string {
    return nodeSep();
}

export function toNamespacedPath(path: string): string {
    return nodeToNamespacedPath(path);
}
