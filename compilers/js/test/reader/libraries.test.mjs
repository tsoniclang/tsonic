import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { describe, find } from "../../reader/describe.mjs";
import { host, one, outside, project, sample } from "./projects.mjs";

const texts = answer =>
    answer.items.map(row =>
        row.members === undefined ? row.text : row.text + " { " + row.members.map(one => one.text).join(" ") + " }",
    );
const short = answer => texts(answer).map(text => text.replace(/^export declare /, "").replace(" implements Copy", ""));

test("a name that is not installed, or has no types, says so", context => {
    const at = outside(context);
    for (const [name, own] of [
        ["other", "other"],
        ["other/part", "other"],
        ["@a/b/c", "@a/b"],
        ["sample:clock", "sample:"],
        ["node:fs", "node:"],
        ["acme:net/http", "acme:"],
        ["@a/b:net", "@a/b:"],
        ["acme/part:tool", "acme/part:"],
    ]) {
        assert.deepEqual(find(name, at), {
            found: false,
            reason:
                `No installed package provides the name ${name}. ` +
                `A package does with the name ${own} in its package.json, or in its tsonic.json if it is written in Tsonic.`,
        });
    }
    assert.match(find("fs", at).reason, /node-types\/fs\.d\.ts/);
});

test("a Node description is local to each importing package", context => {
    const parent = host(context),
        child = join(parent, "nested");
    mkdirSync(join(child, "node-types"), { recursive: true });
    writeFileSync(join(child, "package.json"), '{"type":"module","private":true}');
    assert.equal(find("fs", child).found, false);
    writeFileSync(join(child, "node-types/fs.d.ts"), "export function existsSync(path: string): number;");
    const uses = [parent, child].map(folder => ({ library: find("fs", folder), names: ["existsSync"] }));
    const rows = describe(parent, uses, []);
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0].instance, rows[1].instance);
    assert.notEqual(rows[0].content, rows[1].content);
    for (const row of rows) {
        assert.equal(row.module, "node:fs");
    }
});

test("two packages with one name are two libraries, also with one version", context => {
    for (const version of ["2.0.0", "1.0.0"]) {
        const at = project(context, {
            ...one("export interface Box { open(): number } export declare function f(): Box;"),
            "node_modules/user": { name: "user", version: "1.0.0", types: "export {};" },
            "node_modules/user/node_modules/sample": {
                name: "sample",
                version,
                types: "export interface Box { open(): string } export declare function f(): Box;",
            },
        });
        const uses = [at, join(at, "node_modules/user")].map(from => ({ library: find("sample", from), names: ["f"] }));
        const answer = describe(at, uses, ["open"]),
            [a, b] = answer;
        assert.equal(answer.length, 2);
        assert.deepEqual(
            [short(a)[1], short(b)[1]],
            ["class Box { open(): float64; }", "class Box { open(): string; }"],
        );
        assert.deepEqual(
            [a.instance, b.instance],
            ["sample@1.0.0:node_modules/sample", `sample@${version}:node_modules/user/node_modules/sample`],
        );
        assert.notEqual(a.content, b.content);
        assert.equal(new Set([...a.items, ...b.items].map(row => row.id)).size, 4);
    }
});

test("inputs that can be left out, and any number of inputs", context => {
    const answer = sample(
        context,
        "export declare function f(a: string, b?: number): void; export declare function g(...all: string[]): string;",
        ["f", "g"],
    );
    assert.deepEqual(short(answer), [
        "function f(a: string): void;",
        "function f(a: string, b: float64): void;",
        "function g(...all: Slice<string>): string;",
    ]);
});

test("the native Error conversion applies to callback arguments and direct results", context => {
    const answer = sample(context, "export function watch(listener: (error: Error) => void): Error;", ["watch"]);
    const [call] = answer.links;
    assert.equal(call.inputs[0].inputs[0].kind, "error");
    assert.equal(call.result.kind, "error");
});

test("a local class named Error retains its own identity", context => {
    const answer = sample(context, "declare class Error { value: number; } export function get(): Error;", ["get"]);
    assert.equal(answer.links.find(link => link.name === "get").result.kind, "same");
});
