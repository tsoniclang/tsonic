import assert from "node:assert/strict";
import { test } from "node:test";
import { exercise, text } from "../support/project.mjs";
import { built } from "../support/packages.mjs";

// Functions of a library with an input for the remaining arguments. The real compiler checks and writes the programs.

test("parts of a path as values and as a list", () => {
    const output = built({}, `
        import { join, resolve } from "path";
        import { join as posix } from "path/posix";
        import { join as win32 } from "path/win32";
        export function none(): string { return join(); }
        export function several(): string { return join("a", "..", "b"); }
        export function nine(): string { return join("1", "2", "3", "4", "5", "6", "7", "8", "9"); }
        export function ten(): string { return resolve("/", "1", "2", "3", "4", "5", "6", "7", "8", "9"); }
        export function all(parts: Slice<string>): string { return join(...parts); }
        export function split(text: string): string { const parts = text.split("|"); return posix(...parts); }
        export function front(text: string): string { const parts = text.split("|"); return join(...parts.slice(0, parts.count - 1)); }
        export function back(text: string): string { const parts = text.split("|"); return resolve(...parts.slice(1, parts.count)); }
        export function empty(text: string): string { const parts = text.split("|"); return join(...parts.slice(1, 1)); }
        export function other(text: string): string { const parts = text.split("|"); return win32(...parts); }
    `, ["none", "several", "nine", "ten", "split", "front", "back", "empty", "other"]);
    exercise(output, `
        const nine = "1|2|3|4|5|6|7|8|9";
        assert.deepEqual([api.none(), api.several(), api.nine(), api.ten()], [".", "b", "1/2/3/4/5/6/7/8/9", "/1/2/3/4/5/6/7/8/9"]);
        assert.deepEqual([api.split(nine), api.front(nine), api.back("x|/2|3"), api.empty("a|b"), api.other("a|b")], ["1/2/3/4/5/6/7/8/9", "1/2/3/4/5/6/7/8", "/2/3", ".", "a\\\\b"]);
    `);
    assert.match(text(output, output.manifest.exports[0].module) + "", /\(\.\.\.elementsOf\(/);
});

const sample = {
    types: `export declare function count(name: string, ...all: number[]): string;
        export declare function mixed(...all: (string | number | null)[]): string;
        export declare function show(...all: any[]): string;
        export declare function run(first: string, ...calls: ((text: string) => string)[]): string;
        export declare function first<T>(...all: T[]): T | undefined;
        export declare function later(first?: string, ...all: string[]): string;
        export declare class Bag { constructor(...all: string[]); add(...all: string[]): number; static of(...all: string[]): Bag; words(): string; }`,
    code: `export const count = (name, ...all) => name + all.length + ":" + all.reduce((sum, item) => sum + item, 0);
        export const mixed = (...all) => all.map(item => typeof item).join(), show = (...all) => JSON.stringify(all);
        export const run = (first, ...calls) => calls.reduce((text, call) => call(text), first);
        export const first = (...all) => all[0];
        export const later = (first = "none", ...all) => first + all.length;
        export class Bag { constructor(...all) { this.all = all; } add(...all) { return this.all.push(...all); } static of(...all) { return new Bag(...all); } words() { return this.all.join(" "); } }`,
};

test("any number of values for a function, a constructor and a method of a package", () => {
    const output = built({ sample }, `
        import { Bag, count, first, later, mixed, run, show } from "sample";
        export function counts(): string { const more = [1.5, 2, 3]; return count("a") + count("b", 1, 2) + count("c", ...more) + count("d", ...more.slice(1, 3)); }
        export function kinds(): string { return mixed("a", 1, null) + mixed(); }
        export function shown(): string { const list = [Unknown.from("b"), Unknown.from("c")]; return show(Unknown.from("a"), Unknown.from(1.5), Unknown.from(true)) + show(...list) + show(); }
        export function calls(): string { return run("a", text => text + "b", text => text + "c") + run("z"); }
        export function one(): string { return first("x", "y") ?? "none"; }
        export function given(): string { return later() + later("a") + later("a", "b", "c"); }
        export function bag(): string {
            const words = ["c", "d"];
            let bag = new Bag("a", "b");
            const size = bag.add(...words);
            const other = Bag.of(...words.slice(1, 2));
            return bag.words() + \`\${size}\` + other.words() + new Bag().words();
        }
    `, ["counts", "kinds", "shown", "calls", "one", "given", "bag"]);
    exercise(output, `
        assert.deepEqual([api.counts(), api.kinds(), api.shown()], ["a0:0b2:3c3:6.5d2:5", "string,number,object", '["a",1.5,true]["b","c"][]']);
        assert.deepEqual([api.calls(), api.one(), api.given(), api.bag()], ["abcz", "x", "none0a0a2", "a b c d4d"]);
    `);
});

test("a package gives a rest callback one fresh list on each call", () => {
    const packet = {
        types: "export declare function apply(f: (...values: number[]) => number): number;",
        code: "export const apply = f => f(1, 2, 5) + f(4, 10, 20);",
    };
    const output = built({ packet }, `
        import { apply } from "packet";
        export function rest(): float64 { return apply(list => list[1] + list[2]); }
    `, ["rest"]);
    exercise(output, "assert.equal(api.rest(), 37);");
});
