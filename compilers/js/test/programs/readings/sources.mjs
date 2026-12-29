import { entry as shutdown, surroundings } from "./broker.mjs";
import { readFileSync } from "node:fs";

// The approved source blocks are the test inputs. Supply only their surrounding declarations.
const design = readFileSync(new URL("../../../design/hld/readings.md", import.meta.url), "utf8");
export const sources = new Map(
    Array.from(design.matchAll(/^## (\d+)\. [^\n]+\n[\s\S]*?^```ts\n([\s\S]*?)^```/gm), ([, number, source]) => [
        Number(number),
        source,
    ]),
);
const file =
    `import { attr, native } from "lang:attributes";
import { drop } from "lang:classes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { items: native({ escapes: "no" }) });
declare function started(items: owned<Sequence<int32>>): Sequence<int32>;
` + sources.get(11).split("function visit")[0];
const load = `function load(n: int32): File {
    if (n < 0) { throw new Error("load"); }
    return new File(n);
}
`;
const parse = `function parse(n: int32): int32 {
    if (n < 0) { throw new Error("parse"); }
    return n;
}
`;
const support = new Map([
    [2, file + load + parse + "function save(f: owned<File>, n: int32): int32 { return f.n + n; }"],
    [
        3,
        file +
            `
function open(path: string): File {
    if (path === "") { throw new Error("open"); }
    if (path === "read") return new File(3);
    if (path === "check") return new File(4);
    if (path === "write") return new File(5);
    return new File(path === "close" ? 1 : 6);
}
function read(f: File): void { if (f.n === 3) { throw new Error("read"); } }
function check(f: File): void { if (f.n === 4) { throw new Error("check"); } }
function write(f: mut<File>): void {
    if (f.n === 5) { throw new Error("write"); }
    f.n += 1;
}`,
    ],
    [7, 'function record(n: int32): void { if (n !== 4) { throw new Error("first"); } }'],
    [9, "async function readAt(i: uint32): Task<int32> { return 2; }"],
    [11, file],
    [12, file + load],
    [
        13,
        parse +
            `function log(message: string): void { if (message !== "parse") { throw new Error("log"); } }
function finish(): void {}`,
    ],
    [
        14,
        file +
            `async function open(): Task<File> { return new File(3); }
async function read(f: File): Task<int32> { return f.n; }`,
    ],
]);
export const names = [
    "",
    "sum",
    "run",
    "processFile",
    "shutdown",
    "accumulate",
    "direction",
    "remainder",
    "extend",
    "sumReadings",
    "positives",
    "visit",
    "change",
    "choose",
    "f",
];

export function reading(number) {
    const source = sources.get(number);
    if (number === 4) {
        return surroundings + source + shutdown;
    }
    const entry = number === 11 ? source.slice(source.indexOf("function visit")) : source;
    return (support.get(number) ?? "") + "\n" + (entry.startsWith("export ") ? entry : "export " + entry);
}
