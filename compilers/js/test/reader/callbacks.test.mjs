import { test } from "node:test";
import assert from "node:assert/strict";
import { exercise } from "../support/project.mjs";
import { built as buildPackage } from "../support/packages.mjs";

function built(packages, source, names, options) {
    return buildPackage(packages, source, names, {
        dependencies: { "@tsonic/common": "*" },
        settings: { autoImport: ["lang:all", "common:text"] },
        ...options,
    });
}

// Functions that go to a package and functions that come from one. The real compiler checks and writes them, and Node runs them.

test("a function of a library outlives the variables it was made with", () => {
    const makers = {
        types: `export declare function log(name: string, loud: boolean): (text: string) => string;
            export declare function both(lists: string[], more: string[]): () => string;
            export declare function add(first: number): (second: number, name: string) => (third: number) => string;
            export declare function maybe(yes: boolean): (() => string) | undefined;
            export declare function all(count: number): (() => number)[];
            export declare class Source { reader(prefix: string): () => string; get(value: string, other: string): string; next(): number; }
            export declare function open(name: string): Source;`,
        code: `export const log = (name, loud) => text => name + ":" + (loud ? text.toUpperCase() : text);
            export const both = (lists, more) => () => [...lists, ...more].join();
            export const add = first => (second, name) => third => name + (first + second + third);
            export const maybe = yes => yes ? () => "yes" : undefined;
            export const all = count => Array.from({ length: count }, (_, index) => () => index);
            class Source { count = 0; constructor(name) { this.name = name; this.next = () => { this.count += 1; return this.count; }; }
                reader(prefix) { return () => prefix + this.name; } get(value) { return value; } }
            export const open = name => new Source(name);`,
    };
    const output = built(
        { makers },
        `
        import { add, all, both, log, maybe, open } from "makers";
        function logger(): (text: string) => string { const name = "a"; return log(name, true); }
        function reader(): () => string { const source = open("s"); return source.reader("p"); }
        export function logged(): string { const call = logger(); return \`\${call("x")}\${call("y")}\`; }
        export function read(): string { const call = reader(); return \`\${call()}\${open("t").reader("q")()}\`; }
        export function lists(): string { const own: string[] = ["a"]; const more: string[] = ["b", "c"]; const call = both(own, more); return call(); }
        export function added(): string { const step = add(1); const last = step(2, "n"); return last(4); }
        export function some(yes: boolean): string { const call = maybe(yes); return call === null ? "no" : call(); }
        export function sum(): float64 { const calls = all(4); let total: float64 = 0; for (const call of calls) total += call(); return total; }
        export function same(): string { return open("s").get("a", "b"); }
        export function next(): float64 { const source = open("s"); source.next(); return source.next(); }
    `,
        ["logged", "read", "lists", "added", "some", "sum", "same", "next"],
    );
    exercise(
        output,
        `
        assert.deepEqual([api.logged(), api.read(), api.lists(), api.added(), api.some(true), api.some(false), api.sum(), api.same(), api.next()],
            ["a:Xa:Y", "psqt", "a,b,c", "n7", "yes", "no", 6, "a", 2]);
    `,
    );
});

test("a library calls the functions of a program", () => {
    const calls = {
        types: `export declare function map(list: number[], call: (item: number, index: number, list: number[]) => number): number[];
            export declare function names(list: string[], call: (item: string, index: number, list: string[]) => string): string[];
            export declare function inner(call: (text: string, again: (text: string) => string) => string): string;
            export declare function nested(call: (depth: number) => string): string;
            export declare function pass(value: string, call: (value: string, next: (value: string) => void) => void): string;
            export declare function all(calls: (() => string)[]): string;
            export declare function keep(call: () => string): void;
            export declare function kept(): string;
            export declare function tried(call: () => void): string;
            export declare function again(depth: number): string;`,
        code: `export const map = (list, call) => list.map(call);
            export const names = map;
            export const inner = call => call("a", text => text + "!");
            let deep = null;
            export const nested = call => { deep = call; return call(3); };
            export const again = depth => deep(depth);
            export const pass = (value, call) => { let result = "none"; call(value, next => { result = next; }); return result; };
            export const all = calls => calls.map(call => call()).join();
            let held; export const keep = call => { held = call; }; export const kept = () => held();
            export const tried = call => { try { call(); return "none"; } catch (error) { return error.message; } };`,
    };
    const output = built(
        { calls },
        `
        import { again, all, inner, keep, kept, map, names, nested, pass, tried } from "calls";
        export function doubled(): float64 { let sum: float64 = 0; for (const n of map([1, 2, 3], (n, index, list) => n * 2 + index)) sum += n; return sum; }
        export function named(end: string): string { const tail = end.trim(); return names(["a", "b"], move((x, index, list) => \`\${x}\${tail}\`)).join(","); }
        export function library(): string { return inner((text, call) => call(call(text))); }
        // The library calls the function again before the first call has returned.
        export function deep(): string { return nested((depth) => { if (depth === 0) return "."; const before = \`<\${depth}\`; const inside = again(depth - 1); return \`\${before}\${inside}>\`; }); }
        export function passed(): string { return pass("a", (value, next) => { next(\`\${value}b\`); }); }
        export function list(): string { return all([() => "a", () => "b"]); }
        function store(text: string): void { const own = text.trim(); keep(move(() => own)); }
        export function later(): string { store(" x "); return \`\${kept()}\${kept()}\`; }
        export function failed(): string { return tried(() => { throw new Error("bad"); }); }
    `,
        ["doubled", "named", "library", "deep", "passed", "list", "later", "failed"],
    );
    exercise(
        output,
        `
        assert.deepEqual([api.doubled(), api.named(" z "), api.library(), api.deep(), api.passed(), api.list(), api.later(), api.failed()],
            [15, "az,bz", "a!!", "<3<2<1.>>>", "ab", "a,b", "xx", "bad"]);
    `,
    );
    // What the function captures is only read, and a function that the library can keep owns it.
    const refused = (body, reject) =>
        built(
            { calls },
            'import { keep, tried } from "calls"; export function go(text: string): void { const own = text.trim(); let count: int32 = 0; ' +
                body +
                " }",
            ["go"],
            { reject },
        );
    refused("tried(() => { count += 1; });", /ARROW02/);
    refused("tried(move(() => { count += 1; }));", /ARROW02/);
    refused("keep(() => own);", /ORIGIN02/);
});

test("a function of a library gets functions of the program", () => {
    const layers = {
        types: `export declare function cors(): (url: string, next: () => void) => void;
            export declare function chain(): (first: () => string) => (n: number, second: () => string) => string;
            export declare function many(): ((call: () => string) => string)[];
            export declare function twice(): (n: number) => number;
            export declare class Router { constructor(); use(layer: (url: string, next: () => void) => void): void; run(url: string): string; end(call: () => string): string; }`,
        code: `export const cors = () => (url, next) => { if (url !== "no") next(); };
            export const chain = () => first => (n, second) => first() + n + second();
            export const many = () => [call => call() + "1", call => call() + call()];
            export const twice = () => n => n * 2;
            export class Router {
                #layers = [];
                use(layer) { this.#layers.push(layer); }
                run(url) { let seen = 0; const step = at => { seen += 1; if (at < this.#layers.length) this.#layers[at](url, () => step(at + 1)); }; step(0); return url + seen; }
                get end() { return call => call() + "."; }
            }`,
    };
    const output = built(
        { layers },
        `
        import { Atomic } from "common:atomic";
        import { Arc } from "common:arc";
        import { Router, chain, cors, many, twice } from "layers";
        export function counted(): int32 {
            const count = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            const layer = cors();
            const one = count.clone();
            layer("yes", move(() => { one.value.store(one.value.load() + 1); }));
            const other = count.clone();
            layer("no", move(() => { other.value.store(other.value.load() + 1); }));
            const outer = count.clone();
            // The function of the library runs again inside of the function that it calls.
            layer("yes", move(() => { const inner = outer.clone(); cors()("yes", move(() => { inner.value.store(inner.value.load() + 10); })); }));
            return count.value.load();
        }
        export function chained(end: string): string { const own = end.trim(); return chain()(() => "a")(2, move(() => own)); }
        export function listed(): string { let all = ""; for (const call of many()) all += call(() => "x"); return all; }
        export function doubled(): float64 { return twice()(4); }
        export function routed(): string {
            const router = new Router();
            router.use(cors());
            router.use((url, next) => { if (url !== "stop") next(); });
            return \`\${router.run("go")} \${router.run("stop")} \${router.run("no")} \${router.end(() => "e")}\`;
        }
    `,
        ["counted", "chained", "listed", "doubled", "routed"],
    );
    exercise(
        output,
        `
        assert.deepEqual([api.counted(), api.chained(" z "), api.listed(), api.doubled(), api.routed()], [11, "a2z", "x1xx", 8, "go3 stop2 no1 e."]);
    `,
    );
    const refused = (body, reject) =>
        built(
            { layers },
            'import { cors } from "layers"; export function go(text: string): void { const own = text.trim(); ' +
                body +
                " }",
            ["go"],
            { reject },
        );
    refused('cors()("a", () => { if (own === "") return; });', /ORIGIN02/);
    // A function that comes back as a T has no place in the declaration of the package.
});

test("a library calls an async function of a program again while it waits", () => {
    const both = {
        types: `export declare function both(call: (name: string) => Promise<string>): Promise<string>;
            export declare function wait(turns: number): Promise<void>;`,
        code: `export const wait = async turns => { for (let turn = 0; turn < turns; turn += 1) await null; };
            export const both = async call => { const first = call("a"), second = call("b"); return [await second, await first].join(); };`,
    };
    const output = built(
        { both },
        `
        import { both, wait } from "both";
        export async function main(end: owned<string>): Task<string> {
            const tail = end.trim();
            return await both(move(async (name: string) => {
                const own = tail;
                const seen = name.trim();
                await wait(name === "a" ? 6 : 2);
                return \`\${seen}\${own}\`;
            }));
        }
    `,
        ["main"],
    );
    exercise(
        output,
        `
        const answer = await api.main("!");
        assert.equal(answer, "b!,a!");
    `,
    );
    built(
        { both },
        `
        import { both, wait } from "both";
        export async function go(end: owned<string>): Task<string> {
            const tail = end.trim();
            return await both(move(async (name: string) => { await wait(1); return tail; }));
        }
    `,
        ["go"],
        { reject: /SUSPEND03/ },
    );
});
