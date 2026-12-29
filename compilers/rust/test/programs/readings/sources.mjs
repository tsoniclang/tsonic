import { readFileSync } from "node:fs";
import { entry as shutdown, surroundings } from "./broker.mjs";

// Keep the reviewed source spans verbatim. The surrounding declarations are
// dependencies and library entry points, outside the measured spans.
const design = readFileSync(new URL("../../../design/hld/body-readings.md", import.meta.url), "utf8");
const spans = new Map(
    Array.from(design.matchAll(/^## (\d+)\. [^\n]+\n[\s\S]*?^```ts\n([\s\S]*?)^```/gm), ([, n, text]) => [
        Number(n),
        text,
    ]),
);
const file =
    `
import { attr, native } from "lang:attributes";
import { drop } from "lang:classes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { items: native({ escapes: "no" }) });
declare function started(items: owned<Sequence<int32>>): Sequence<int32>;
function* pending(): Sequence<int32> {
    try {
        yield 1;
    } finally {
        throw new Error("close");
    }
}
` + spans.get(11);

const support = new Map([
    [
        2,
        file +
            `
function load(n: int32): File { if (n < 0) throw new Error("load"); return new File(n); }
function parse(n: int32): int32 { if (n < 0) throw new Error("parse"); return n; }
function save(f: owned<File>, n: int32): int32 { return f.n + n; }`,
    ],
    [
        3,
        file +
            `
function open(path: string): File {
    if (path === "") throw new Error("open");
    return new File(path === "close" ? 2 : 1);
}
function read(f: File): void { if (f.n === 3) throw new Error("read"); }
function check(f: File): void { if (f.n === 4) throw new Error("check"); }
function write(f: mut<File>): void { if (f.n === 5) throw new Error("write"); f.n += 1; }`,
    ],
    [5, "function twice(f: mut<() => void>): void { f(); f(); }"],
    [7, "function sumItems(xs: int32[]): int32 { let n = 0; for (const x of xs) n += x; return n; }"],
    [8, "function before(): int32 { return 1; }\nfunction after(): int32 { return 2; }"],
    [9, "async function readNext(): Task<int32> { return 2; }"],
    [12, file + '\nfunction acquire(n: int32): File { if (n < 0) throw new Error("acquire"); return new File(n); }'],
    [
        13,
        `function read(): int32 { throw new Error("read"); }
function note(): void { throw new Error("note"); }`,
    ],
    [
        14,
        file +
            `
async function open(): Task<File> { return new File(3); }
async function read(file: File): Task<int32> { return file.n; }`,
    ],
]);

// Change only the called functions. The selected source and the authored
// names of the measured statement and expression occurrences stay fixed.
function dependencies(number, variant) {
    if (number === 13 && variant) {
        const n = variant === "caught" ? -1 : 7;
        return `function load(n: int32): int32 { if (n < 0) throw new Error("read"); return n; }
function read(): int32 { return load(${n}); }
function note(): void { load(1); }`;
    }
    if (number === 14 && variant) {
        const n = variant === "closeFails" ? 2 : 3;
        return (
            file +
            `
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
declare function later(): Task<void>;
async function open(): Task<File> { return new File(${n}); }
async function read(file: File): Task<int32> { const n = file.n; await later(); return n; }`
        );
    }
    return support.get(number) ?? "";
}

export function reading(number, variant) {
    const body = spans.get(number);
    if (number === 4) {
        return { entry: "shutdown", name: "retire", source: surroundings + body + shutdown };
    }
    if (number === 11) {
        return {
            entry: "visit",
            name: "File",
            source: file + "\nexport function visit(n: int32): int32 { const file = new File(n); return file.n; }",
        };
    }
    const name = /function\*? (\w+)/.exec(body)[1];
    const source = dependencies(number, variant) + "\n" + (body.startsWith("export ") ? body : "export " + body);
    return { entry: name, name, source };
}
