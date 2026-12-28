import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { Reader } from "../../command/reader.mjs";
import { answerSteps, linkSteps } from "../../command/steps.mjs";
import { support, supported } from "../../command/support.mjs";
import { describe, find } from "../../libraries/describe.mjs";
import { loadsFrom } from "../../libraries/find.mjs";
import { contentOf } from "../../libraries/homes.mjs";
import { StandIn } from "../support/standin.mjs";

// These tests read the steps that the command gets. `npm.test.mjs` has the programs.

mkdirSync(".temp", { recursive: true });
const everything = { ...support, data: true };

// A project with the packages of test/libraries/packages and the types of Node, and with a package `sample` of these types.
function installed(types = "export {};") {
    const made = mkdtempSync(resolve(".temp/describe-")), sample = join(made, "node_modules/sample");
    cpSync(new URL("./packages/", import.meta.url), join(made, "node_modules"), { recursive: true });
    writeFileSync(join(made, "package.json"), '{"private":true,"type":"module"}');
    cpSync(new URL("./node-types/", import.meta.url), join(made, "node-types"), { recursive: true });
    mkdirSync(sample);
    writeFileSync(join(sample, "package.json"), JSON.stringify({ name: "sample", version: "1.0.0", type: "module", exports: { types: "./index.d.ts", default: "./index.js" } }));
    writeFileSync(join(sample, "index.d.ts"), types);
    writeFileSync(join(sample, "index.js"), "");
    return made;
}
const read = (at, uses, members = []) => describe(at, uses.map(([name, names]) => ({ library: find(name, at), names })), members);
const sample = (types, names, members) => read(installed(types), [["sample", names]], members);

function given(modules, support) {
    const standin = new StandIn([...answerSteps(supported(modules, support), [])]);
    standin.finish();
    return standin;
}
// The omissions as the command gets them: name, inputs, reason. An input is a list of the types that it can have.
const typeOf = ({ text, kinds, values }) => text === undefined ? "[" + kinds.join("|") + "]" : [text, ...values.map(value => JSON.stringify(value))].join(" ");
const left = standin => [...standin.omitted.values()].map(({ name, inputs, reason }) => [name, inputs?.map(types => types.map(typeOf).join(" or ")) ?? null, reason]);
const texts = standin => [...standin.declared.values()].map(row => row.text);

const uses = [["texts", ["Store", "Token", "Settings", "count", "version", "increase", "map", "longest", "later", "split", "show", "read", "sum", "compile", "rule", "check", "none"]],
    ["page", ["Page"]], ["tree", ["grow", "walk", "same", "Node", "Walker"]], ["fs", ["readFileSync", "statSync", "existsSync", "readdirSync", "writeFileSync"]]];
const members = ["set", "get", "size", "label", "each", "text", "at", "limit", "accept", "render", "parse", "use", "value", "children", "enter", "isFile", "encoding", "recursive"];
const packages = read(installed(), uses, members);

test("the steps for a module are in the order of its answer", () => {
    const modules = sample('export declare function f(a: "x" | "y", b?: number): string;', ["f"]), [{ instance, module, native, content, items }] = modules;
    const [one, two] = items.map(item => item.id);
    const facts = id => [["requires", id, "whole", 0, "nothing", null], ["thread", id, "program", 0], ["allow", id, 0, "x"], ["allow", id, 0, "y"]];
    assert.deepEqual(given(modules, support).steps, [["module", instance, module, native, content],
        ["item", one, "f", "f", "export declare function f(a: string): string;"],
        ["item", two, "f", "f", "export declare function f(a: string, b: float64): string;"], ...facts(one), ...facts(two)]);
});

test("everything in an answer is declared or omitted, with either support", () => {
    for (const taken of [support, everything]) {
        const standin = given(packages, taken), there = id => standin.declared.has(id) || standin.omitted.has(id);
        for (const row of packages) {
            for (const item of row.items) {
                assert.ok(there(item.id), item.text);
                for (const member of item.members ?? []) assert.ok(there(member.id) || standin.omitted.has(item.id), member.text);
            }
            for (const item of row.omitted) assert.ok(there(item.id) || standin.omitted.has(item.owner), item.name);
            const { passes } = standin.modules.get(JSON.stringify([row.instance, row.module]));
            for (const { name, id } of row.passes) assert.ok(passes.some(row => row.name === name && row.id === id) || [...standin.omitted.values()].some(row => row.name === name), name);
        }
    }
    const full = given(packages, everything);
    assert.deepEqual(left(full).filter(([, , reason]) => reason.startsWith("not supported yet")), []);
    assert.ok(full.declared.size > 60);
    assert.ok(["member", "refer"].every(word => full.steps.some(([name]) => name === word)));
});

test("what the compiler cannot take is omitted with what is missing", () => {
    const types = `export declare class Box { size: number }
        export declare function plain(text: string | null): number;
        export declare function make(): Box; export declare function use(box: Box, name: string): void;
        export declare function first<T>(value: T): T;
        export declare function wait(): Promise<void>;
        export declare function sum(list: number[]): number;
        export declare function each(call: (index: number) => void): void;
        export declare function next(): () => string; export declare function after(name: string): () => string;
        export declare class Bag<T> { size: number } export declare function any(): any;
        export interface Need { list: string[]; more?: Need } export declare function need(value: Need): void;
        export interface Mode { kind: "a" | "b"; other?: "c"; name?: string } export declare function mode(value: Mode): void;`;
    const names = ["Box", "plain", "make", "use", "first", "wait", "sum", "each", "next", "after", "Bag", "any", "need", "mode"];
    const standin = given(sample(types, names, ["size", "kind", "other", "name"]), support);
    assert.deepEqual(texts(standin).filter(text => /^export declare function|^export declare class/.test(text)), ["export declare function plain(text: string | null): float64;", "export declare function make(): Box;", "export declare function use(box: Box, name: string): void;", "export declare function first<T>(value: T): T;", "export declare function wait(): Task<void>;",
        "export declare function sum(list: Slice<float64>): float64;", "export declare function each(call: owned<(index: float64) => void>): void;", "export declare function next(): () => string;", "export declare function after(name: owned<string>): () => string;", "export declare function any(): Unknown;", "export declare function mode(value: Mode): void;",
        "export declare class Box implements ImplicitlyCopyable", "export declare class Bag implements ImplicitlyCopyable", "export declare class Mode implements ImplicitlyCopyable"]);
    assert.deepEqual(texts(standin).filter(text => !text.startsWith("export")).sort(), ["constructor();", "constructor();", "constructor(kind: string);", "name: string | null;", "readonly kind: string;", "size(): float64;", "size(): float64;", "size(value: float64): void;", "size(value: float64): void;"]);
    assert.deepEqual(left(standin).sort(([a], [b]) => a < b ? -1 : 1), [
        ["Need", null, "not supported yet: plain data that is not copied"],
        ["need", ["[object]"], "not supported yet: Need"], ["other", null, "not supported yet: a list of values for a field"]]);
});

test("the inputs of an omission are the types that they can have, with their kinds", () => {
    const row = { instance: "a@1", module: "a", native: "a", content: "1", items: [], refers: [], passes: [], facts: [], links: [] };
    const of = inputs => new StandIn([...answerSteps([{ ...row, omitted: [{ id: "i", owner: null, name: "f", inputs, reason: "why" }] }], [])]);
    const text = { text: "string", kind: "text", values: ["a", "b"] }, number = { text: "float64 | null", kind: "number", values: null };
    assert.deepEqual(left(of(null)), [["f", null, "why"]]);
    assert.deepEqual(left(of([])), [["f", [], "why"]]);
    const found = of([[text, number], [{ kinds: ["function", "null"], native: "F" }], [{ kinds: [], native: "symbol" }]]);
    assert.deepEqual(left(found), [["f", ['string "a" "b" or float64 | null', "[function|null]", "[]"], "why"]]);
    assert.deepEqual(found.omitted.get("i").inputs[0].map(type => type.kinds), [["text"], ["number", "null"]]);
});

test("the stand-in refuses what breaks a rule", () => {
    const start = [["module", "a@1", "a", "a", "1"], ["call", "o", null, "f", "why"], ["input"]];
    const wrong = (steps, message) => assert.throws(() => new StandIn([...start, ...steps]), message);
    wrong([["kind", "text"]], /without a type/);
    wrong([["alternative", "string"], ["kind", "other"]], /unknown kind/);
    wrong([["end"], ["item", "o", "f", "f", "export declare function f(): void;"]], /used twice/);
    wrong([["end"], ["thread", "other", "any", 0]], /not declared/);
    wrong([["end"], ["other"]], /unknown step/);
});

test("the reader answers each name with its module or a reason", () => {
    const at = installed("export declare function f(): string;"), reader = new Reader();
    const steps = [];
    for (const [name, member] of [["sample", "f"], ["none", "g"]]) {
        reader.use("project", at, name);
        reader.name(member);
    }
    reader.read(at);
    while (reader.next()) steps.push(reader.word() === "found" ? [reader.word(), reader.number(0), reader.text(1), reader.text(2)] :
        reader.word() === "missing" ? [reader.word(), reader.number(0), reader.text(1)] : [reader.word(), reader.text(0), reader.form(1) === "text" ? reader.text(1) : null]);
    const [, instance, module] = steps.find(([word]) => word === "module");
    assert.deepEqual(steps.slice(-2), [["found", 0, instance, module], ["missing", 1, "No installed package provides the name none. A package does with the name none in its package.json, or in its tsonic.json if it is written in Tsonic."]]);
});

// The steps for the backend, one row for each link with the names of the functions, and what is refused.
function linked(modules, change = () => {}, loads = () => true) {
    const sites = modules.flatMap(row => row.items.flatMap(item => [...item.members === undefined ? [item] : [], ...(item.members ?? []).filter(member => member.inputs !== undefined)])
        .map(({ id, name }) => ({ id, instance: row.instance, module: row.module, name })));
    change(sites);
    const rows = [], findings = [], names = new Map(sites.map(row => [row.id, row.name]));
    for (const [word, ...values] of linkSteps(sites, modules, { loads, contentOf })) {
        if (word === "refuse") findings.push(values[0].replace(/of \S+/, "of it"));
        else if (word === "value" || word === "static") rows.at(-1).push(word === "value" ? values.join(" ") : "static " + values[0]);
        else rows.push(word === "function" ? [names.get(values[0]) ?? values[0], ...values.slice(1)] : [word, ...values]);
    }
    return { calls: rows, findings };
}

test("the backend gets each link with its conversions", () => {
    const types = `export declare function f(a: string | null, b?: number): string | undefined;
        export declare function each(call: (item: string | undefined, index: number) => string | boolean): void;
        export declare const version: string;`;
    const { calls, findings } = linked(sample(types, ["f", "each", "version"]));
    assert.deepEqual(findings, []);
    assert.deepEqual(calls.filter(([name]) => name === "f"), [["f", "function", "sample", "named", "f", "null 1", "same 0", "null 1", "text 0"],
        ["f", "function", "sample", "named", "f", "null 1", "same 0", "same 0", "null 1", "text 0"]]);
    assert.deepEqual(calls.find(([name]) => name === "version"), ["version", "read", "sample", "named", "version", "text 0"]);
    const [, , , , , kind] = calls.find(([name]) => name === "each");
    assert.equal(kind, "function 3");
});

test("the backend gets members, plain data and its fixed fields", () => {
    const types = `export declare class Box { constructor(size: number); static of(list: string[]): Box; size: number; wait(): Promise<Uint8Array>; }
        export interface Mode { name: string; more?: boolean; one: 1; yes: true; text: "t"; none: null } export declare function use(mode: Mode, box: Box, ...list: string[]): void;
        export declare function run(call: (...list: string[]) => void): void;`;
    const { calls, findings } = linked(sample(types, ["Box", "use", "run"], ["of", "size", "wait", "more"])), rows = name => calls.filter(row => row[0] === name).map(row => row.slice(1));
    assert.deepEqual(findings, []);
    assert.ok(rows("constructor").some(row => row.join() === "new,sample,named,Box,same 0,same 0") && rows("constructor").some(row => row.join() === "make,,object,Mode"));
    assert.deepEqual(rows("of"), [["function", "sample", "named", "Box", "static of", "list 1", "same 0", "same 0"]]);
    assert.deepEqual(rows("size"), [["read", "", "object", "size", "same 0"], ["write", "", "object", "size", "same 0", "same 0"]]);
    assert.deepEqual(rows("wait"), [["function", "", "object", "wait", "task 1", "bytes 0"]]);
    assert.deepEqual(rows("use")[0], ["function", "sample", "named", "use", "data 0", "same 0", "spread 1", "same 0", "same 0"]);
    assert.deepEqual(rows("run"), [["function", "sample", "named", "run", "rest 2", "list 1", "text 0", "same 0", "same 0"]]);
    const at = calls.findIndex(([word]) => word === "object");
    assert.deepEqual(calls.slice(at + 1), [["field", "name", false, "same 0"], ["field", "more", true, "same 0"], ["fixed", "one", 1], ["fixed", "yes", true], ["fixed", "text", "t"], ["fixed", "none", null]]);
});

test("functions of files get no link, and a repeated link is left to the backend", () => {
    const modules = sample("export declare function f(): string;", ["f"]);
    assert.deepEqual(linked(modules, sites => { sites[0].instance = "project"; }).calls, []);
    assert.deepEqual(linked(modules, sites => { sites[0].id = "other"; }), { calls: [], findings: [] });
    assert.equal(linked(modules.map(row => ({ ...row, links: [...row.links, ...row.links] }))).calls.length, 2);
});

test("a library in another state or in another copy is refused", () => {
    const at = installed("export declare function f(): string;"), modules = read(at, [["sample", ["f"]]]);
    assert.deepEqual(linked(modules, undefined, loadsFrom(at, ["sample"])).findings, []);
    assert.deepEqual(linked(modules, undefined, loadsFrom(installed(), ["sample"])), { calls: [], findings: ["f of it is in a copy of sample that the output cannot load."] });
    writeFileSync(join(at, "node_modules/sample/index.d.ts"), "export declare function f(): number;");
    assert.deepEqual(linked(modules), { calls: [], findings: ["f of it is described from another state of the library."] });
});

test("two packages of a program can ask for the same names", () => {
    const at = installed("export declare function one(): void;\nexport declare function two(): void;\n");
    const [{ items, libraries }] = read(at, [["sample", ["one"]], ["sample", ["one", "two"]]]);
    assert.deepEqual(items.map(item => item.name), ["one", "two"]);
    assert.equal(libraries.length, 2);
});

test("one hoisted declaration cannot authorize another executable or subpath", () => {
    const root = mkdtempSync(resolve(".temp/hoisted-")), dependency = join(root, "node_modules/dependency");
    const types = join(root, "node_modules/@types/p");
    mkdirSync(types, { recursive: true });
    writeFileSync(join(types, "package.json"), JSON.stringify({ name: "@types/p", version: "1.0.0",
        exports: { ".": "./index.d.ts", "./feature": "./feature.d.ts", "./alias": "./alias.d.ts" } }));
    for (const name of ["index", "feature"]) writeFileSync(join(types, name + ".d.ts"), "export declare function f(): string;");
    for (const [folder, version] of [[root, "1.0.0"], [dependency, "2.0.0"]]) {
        const pkg = join(folder, "node_modules/p");
        mkdirSync(pkg, { recursive: true });
        writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "p", version, type: "module",
            exports: { ".": "./index.js", "./feature": "./feature.js", "./alias": "./alias.js" } }));
        for (const name of ["index", "feature"]) writeFileSync(join(pkg, name + ".js"), 'throw new Error("must not run"); export function f() {}');
        symlinkSync(join(root, "node_modules/p/feature.js"), join(pkg, "alias.js"));
    }
    writeFileSync(join(types, "alias.d.ts"), "export declare function f(): string;");
    function links(specifier, folders, output) {
        const reader = new Reader();
        for (const folder of folders) {
            reader.use("project", folder, specifier);
            reader.name("f");
        }
        reader.read(root);
        const [, id] = reader.steps().find(([word]) => word === "item");
        const found = reader.steps().filter(([word]) => word === "found");
        assert.equal(found.length, folders.length);
        const [, , instance, module] = found[0];
        assert.ok(found.every(([, , at, name]) => at === instance && name === module));
        reader.site(id, instance, module, "f");
        reader.link(output);
        const steps = reader.steps();
        if (steps[0][0] !== "refuse") assert.ok(steps.some(([word, file]) => word === "inputFile" && file.endsWith(".d.ts")));
        return steps.map(([word]) => word).filter(word => word !== "inputFile");
    }
    for (const name of ["p", "p/feature"]) {
        assert.deepEqual(links(name, [root], root), ["function", "value"]);
        assert.deepEqual(links(name, [dependency], dependency), ["function", "value"]);
        assert.deepEqual(links(name, [dependency], root), ["refuse"]);
        assert.deepEqual(links(name, [root, dependency], root), ["refuse"]);
        assert.deepEqual(links(name, [dependency, root], dependency), ["refuse"]);
    }
    assert.deepEqual(links("p/alias", [dependency, root], root), ["function", "value"]);
});

test("reader refusals keep the first selected provider even when a declaration has several names", () => {
    const modules = sample("export declare function first(): string; export declare function second(): string;", ["first", "second"]);
    const [{ instance, module, items }] = modules;
    const sites = items.map(({ id, name }) => ({ id, instance, module, name })).reverse();
    const rows = [...linkSteps(sites, modules, { loads: () => false, contentOf })];
    assert.deepEqual(rows, [["refuse", sites[0].name + " of " + instance + " is in a copy of sample that the output cannot load.", sites[0].id]]);
});
