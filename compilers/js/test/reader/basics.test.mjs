import assert from "node:assert/strict";
import { test } from "node:test";
import { compile, exercise } from "../support/project.mjs";
import { built } from "../support/packages.mjs";

test("a package re-exports one class, callback and promise through a named import", () => {
    const sample = {
        manifest: { type: "module", types: "./index.d.ts", main: "./index.js" },
        files: {
            "index.d.ts": 'export { Box, twice } from "./values.js";',
            "values.d.ts": `export class Box { constructor(value: string); readonly value: string; }
            export function twice(box: Box, call: (item: string) => string): Promise<string>;`,
            "index.js": `export class Box { constructor(value) { this.value = value; } }
            export async function twice(box, call) { return call(call(box.value)); }`,
        },
    };
    const result = built(
        { sample },
        `
        import { Box, twice } from "sample";
        export async function go(): Task<string> {
            const box = new Box("a");
            return await twice(box, text => text + "b");
        }
    `,
        ["go"],
    );
    exercise(result, 'assert.equal(await api.go(), "abb");');
});

test("a selected file copies the visible typed array and returns a growable list", () => {
    const output = compile(
        {
            "main.ts": `import { increment } from "./host.js";
            export function go(): int16 {
                const values: int16[] = [1, 2, 3, 4];
                let result = increment(values.slice(1, 3));
                result.push(5);
                return result[0] + result[1] + result[2] + values[1];
            }`,
            "host.js": `export function increment(values) {
            if (!(values instanceof Int16Array) || values.length !== 2) throw new Error("array");
            values[0] += 1;
            return values;
        }`,
            "host.d.ts": "export function increment(values: Int16Array): Int16Array;",
        },
        { names: ["go"] },
    );
    exercise(output, "assert.equal(api.go(), 13);");
});

test("a simple export stays available beside an unsupported declaration", () => {
    const output = built(
        {
            mixed: {
                types: "export function choose<T>(item: T): T; export function size(items: string[]): number;",
                code: "export function size(items) { return items.length; }",
            },
        },
        'import { size } from "mixed"; export function go(): float64 { return size(["a", "b"]); }',
        ["go"],
    );
    exercise(output, "assert.equal(api.go(), 2);");
});

test("nullable array inputs have sized arms and preserve absence at a setter and a call", () => {
    const output = built(
        {
            lists: {
                types: `export class Sample { constructor(); bytes: Uint8Array | null; }
            export function count(items: string[] | undefined): number;`,
                code: `export class Sample {
                set bytes(input) {
                    if (input !== null && !(input instanceof Uint8Array)) throw new Error("expected bytes");
                    this.data = input;
                }
                get bytes() { return this.data; }
            }
            export function count(items) { return items === undefined ? -1 : items.length; }`,
            },
        },
        `import { Sample, count } from "lists";
        export function run(): boolean {
            const sample = new Sample();
            const data: uint8[] = [3, 7];
            sample.bytes(data);
            const got = sample.bytes();
            if (got === null || got.len() !== 2 || got[1] !== 7) return false;
            sample.bytes(null);
            const words: string[] = ["a", "b"];
            return sample.bytes() === null && count(null) === -1 && count(words) === 2;
        }`,
        ["run"],
    );
    exercise(output, "assert.equal(api.run(), true);");
});
