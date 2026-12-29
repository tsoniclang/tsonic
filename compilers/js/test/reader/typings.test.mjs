import assert from "node:assert/strict";
import { test } from "node:test";
import { built } from "../support/packages.mjs";
import { compile } from "../support/project.mjs";

const cases = [
    ["conditional type", "export function choose(): string extends string ? number : boolean;"],
    ["mapped type", 'export function choose(): { [K in "x"]: string };'],
    ["computed member", "export interface Fields { [Symbol.iterator](): string } export function choose(): Fields;"],
    ["indexed access", 'export function choose(): { x: number }["x"];'],
    ["generic function", "export function choose<T>(value: T): T;"],
    ["generic declaration", "export class choose<T> { value: T }"],
    ["generic type", "export function choose(): Array<string>;"],
    ["overloaded", "export function choose(): string; export function choose(input: number): number;"],
    ["union", "export function choose(): string | number;"],
    ["intersection", "export function choose(): { a: string } & { b: string };"],
    ["tuple", "export function choose(): [number, string];"],
    ["literal type", 'export function choose(input: "x"): string;'],
    ["any", "export function choose(input: any): void;"],
    ["unknown", "export function choose(): unknown;"],
    ["index signature", "export function choose(): { [name: string]: string };"],
];
for (const [form, declaration] of cases) {
    test("a named import rejects " + form + " and gives the adapter remedy", () => {
        const { stderr } = built(
            {
                helper: {
                    types: declaration,
                    code: 'throw new Error("do not run this file"); export function choose() {}',
                },
            },
            'import { choose } from "helper"; export function main(): void {}',
            undefined,
            { reject: /choose.*small \.js file with simple types/ },
        );
        assert.match(stderr, new RegExp(form));
        assert.match(stderr, /main\.ts/);
        assert.doesNotMatch(stderr, /do not run this file/);
    });
}

test("a native shape cannot supply the type of an ordinary call", () => {
    const { stderr } = compile(
        {
            "main.ts": 'import { choose } from "./helper.js"; export function main(): void { choose(); }',
            "helper.js": 'throw new Error("do not run this file"); export function choose() {}',
            "helper.d.ts": cases[0][1],
        },
        { reject: /main\.ts/ },
    );
    assert.match(stderr, /choose/);
    assert.doesNotMatch(stderr, /do not run this file/);
});
