import {
    ParsedPath,
    basename,
    delimiter,
    dirname,
    extname,
    format,
    isAbsolute,
    join,
    matchesGlob,
    normalize,
    parse,
    relative,
    resolve,
    sep,
    toNamespacedPath,
} from "node:path/win32";

export function main(): void {
    const value = join("a", "b.txt");
    if (value !== "a\\b.txt" || dirname(value) !== "a") {
        throw new Error("join");
    }
    if (basename(value) !== "b.txt" || extname(value) !== ".txt") {
        throw new Error("name");
    }
    if (normalize(value) !== value) {
        throw new Error("normalize");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkParsedPathFields(subject: ParsedPath): void {
    observe(subject.root);
    observe(subject.dir);
    observe(subject.base);
    observe(subject.ext);
    observe(subject.name);
}

function checkParsedPathConstruction(root: string, dir: string, base: string, ext: string, name: string): void {
    new ParsedPath(root, dir, base, ext, name);
}

function checkBasename(path: string): void {
    basename(path);
}
function checkDelimiter(): void {
    delimiter();
}
function checkDirname(path: string): void {
    dirname(path);
}
function checkExtname(path: string): void {
    extname(path);
}
function checkFormat(path: ParsedPath): void {
    format(path);
}
function checkIsAbsolute(path: string): void {
    isAbsolute(path);
}
function checkJoin(): void {
    join();
}
function checkMatchesGlob(path: string, pattern: string): void {
    matchesGlob(path, pattern);
}
function checkNormalize(path: string): void {
    normalize(path);
}
function checkParse(path: string): void {
    parse(path);
}
function checkRelative(from: string, to: string): void {
    relative(from, to);
}
function checkResolve(): void {
    resolve();
}
function checkSep(): void {
    sep();
}
function checkToNamespacedPath(path: string): void {
    toNamespacedPath(path);
}
