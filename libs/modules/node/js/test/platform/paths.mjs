// The installed client and its Node control resolve from the same directory.
import { posix, win32 } from "node:path";

const paths = [
    "",
    ".",
    "..",
    "/",
    "//",
    "///",
    "a",
    "a/",
    "a//",
    "/a",
    "//a",
    "/a/",
    "a/b",
    "a//b",
    "a/b/",
    "/a/b/c",
    "./a",
    "../a",
    "a/.",
    "a/..",
    "a/../..",
    "a/../../b",
    "/..",
    "/../a",
    "a/./b/../c",
    ".hidden",
    "a/.hidden",
    "a.txt",
    "a.b.c",
    "a.",
    "..a",
    "...",
    ".a.b",
    "a.b/",
    "a/b.txt/",
    "é/ü.ß",
    "/é",
    ". /a",
    "a b/c d",
    "b/",
    "/ab/a/",
    "/😀/",
    "😀/",
];
const pairs = ["", ".", "/", "a", "a/b", "/a/b", "../c", "..", "b/.."];
const suffixes = ["", "a", ".txt", "b.txt", "/", "txt", "ab", "ba", "aaa"];
const windows = [
    "\\",
    "\\\\",
    "C:",
    "C:\\",
    "C:/a/b",
    "c:a",
    "C:..\\x",
    "d:\\a\\",
    "\\\\server",
    "\\\\server\\share",
    "\\\\server\\share\\",
    "//server/share/a/b",
    "\\\\.\\PHYSICALDRIVE0",
    "\\\\?\\C:\\a",
    "\\\\?\\COM1:",
    "CON:",
    "con:a",
    "NUL",
    "CONx",
    "a\\CON:b",
    "a:b",
    "x:\\..",
    "a\\..\\C:",
    ".\\C:x",
    "a\\b\\..\\c",
    "C:\\a.txt",
    "C:.hidden",
    "\\a\\b.c",
    "a:\\",
    "1:x",
    "test:",
    "a\\b:",
    "..\\..\\a",
    "C:\\A\\b",
    "C:\\b\\",
    "C:\\😀\\",
];
const windowsPairs = [
    "",
    ".",
    "\\",
    "C:",
    "C:\\a",
    "c:\\A\\b",
    "D:\\x",
    "\\\\s\\h\\a",
    "\\\\s\\i",
    "\\\\t\\h",
    "a\\b",
    "..",
    "//",
    "\\a",
    "CON:",
];

const globs = [
    ["x", "!a"],
    ["!a", "!a"],
    ["a", "a/**"],
    ["a//b", "a/b"],
    ["a/", "a"],
    ["foo", "@(foo|bar)"],
    ["b", "{a..e}"],
    ["1", "{1..3}"],
    ["a\\b", "a/b"],
    ["a/b", "a\\b"],
    ["A", "a"],
    ["a", "[a-z]"],
    ["-1", "{-2..1}"],
    ["-02", "{-03..1}"],
    ["2", "{-1..3..-3}"],
    ["4", "{8..0..2}"],
    ["a1", "a{0..9}"],
    ["1", "{01..05}"],
    ["04", "{01..05}"],
    ["b", "{a..e..2}"],
    ["c", "{a..e..2}"],
    ["a", "{d..a}"],
    [".a", "*"],
    [".a", "[.]a"],
    [".a", "[.a]a"],
    [".a", "@(.a|b)"],
    [".a", "*.a"],
    [".a/x", "**/x"],
    ["a/", "a/**"],
    ["a", "a/"],
    ["", ""],
    ["", "*"],
    ["", "**"],
    ["/", "**"],
    ["a", "**/"],
    ["b/", "b/*"],
    ["a/b", "a/**/b"],
    ["a/b/c", "a/**/c"],
    ["a/b/c", "a/*"],
    ["a", "!(b)"],
    ["aa", "+(a|b)"],
    ["a", "*(a|b)"],
    ["abc", "a?(b)c"],
    ["f.ext", "!(bar|baz).ext"],
    ["foo.ts", "*.{js,ts}"],
    ["x", "[!a]"],
    ["a", "[[:alpha:]]"],
    ["9", "[[:digit:]]"],
    ["#", "[[:alnum:]]"],
    ["ab", "a@(*)b"],
    ["*", "[*]"],
    ["x", "["],
    ["[abc", "[abc"],
    ["{1..x}", "{1..x}"],
];

export function pathCase(windowsRules, folder) {
    const rules = windowsRules ? win32 : posix;
    const singles = windowsRules ? [...paths, ...windows] : paths;
    const twos = windowsRules ? windowsPairs : pairs;
    const source = `import { basename, dirname, extname, isAbsolute, join, matchesGlob, normalize, relative, resolve } from "node:path${windowsRules ? "/win32" : ""}";
import { stdout } from "node:process";

function show(value: string): void {
    stdout().write("[" + value + "]\\n");
}

export function main(): void {
    const paths: string[] = ${JSON.stringify(singles)};
    const suffixes: string[] = ${JSON.stringify(suffixes)};
    const pairs: string[] = ${JSON.stringify(twos)};
    const targets: string[] = ${JSON.stringify(globs.map(([path]) => path))};
    const patterns: string[] = ${JSON.stringify(globs.map(([, pattern]) => pattern))};
    for (let i: uint32 = 0; i < targets.len(); i += 1) show(matchesGlob(targets[i], patterns[i]) ? "true" : "false");
    for (const path of paths) {
        show(basename(path));
        show(dirname(path));
        show(extname(path));
        show(isAbsolute(path) ? "true" : "false");
        show(normalize(path));
        for (const suffix of suffixes) show(basename(path, suffix));
    }
    for (const first of pairs) {
        for (const second of pairs) {
            show(join(first, second));
            show(relative(first, second));
            show(resolve(first, second));
        }
    }
}
`;
    const lines = [];
    const before = process.cwd();
    try {
        process.chdir(folder);
        for (const [path, pattern] of globs) {
            lines.push(rules.matchesGlob(path, pattern));
        }
        for (const path of singles) {
            for (const name of ["basename", "dirname", "extname", "isAbsolute", "normalize"]) {
                lines.push(rules[name](path));
            }
            for (const suffix of suffixes) {
                lines.push(rules.basename(path, suffix));
            }
        }
        for (const first of twos) {
            for (const second of twos) {
                for (const name of ["join", "relative", "resolve"]) {
                    lines.push(rules[name](first, second));
                }
            }
        }
    } finally {
        process.chdir(before);
    }
    return { source, expected: lines.map(value => `[${value}]\n`).join("") };
}

// Suffix length uses the target's text units. These cases receive no
// common declaration credit, and each suffix still runs on every path.
export function suffixCase(windowsRules, native) {
    const rules = windowsRules ? win32 : posix;
    const singles = windowsRules ? [...paths, ...windows] : paths;
    const values = ["a😀", "aa😀", "😀a"];
    const source = `import { basename } from "node:path${windowsRules ? "/win32" : ""}";
import { stdout } from "node:process";

export function main(): void {
    const paths: string[] = ${JSON.stringify(singles)};
    const suffixes: string[] = ${JSON.stringify(values)};
    for (const path of paths) {
        for (const suffix of suffixes) stdout().write("[" + basename(path, suffix) + "]\\n");
    }
}
`;
    let expected = "";
    for (const path of singles) {
        for (const suffix of values) {
            const longer = native && Buffer.byteLength(suffix) > Buffer.byteLength(path);
            const value = longer ? rules.basename(path) : rules.basename(path, suffix);
            expected += `[${value}]\n`;
        }
    }
    return { source, expected };
}
