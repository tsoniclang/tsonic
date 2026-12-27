import assert from "node:assert/strict";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { describe } from "../../libraries/describe.mjs";
import { find } from "../../libraries/find.mjs";
import { built, project } from "../support/packages.mjs";
import { exercise } from "../support/project.mjs";

// Classes and interfaces with type parameters, which are described for the types that a package names.

const types = `
    export interface User { name(): string }
    export declare class List<T> { constructor(first?: T); add(value: T): this; at(index: number): T | undefined; count(): number }
    export declare class Names extends List<string> { constructor(); joined(): string }
    export declare class Sorted<T> extends List<T> { least(): T | undefined }
    export declare function names(): List<string>;
    export declare function more(): List<string>;
    export declare function numbers(): List<number>;
    export declare function sorted(): Sorted<number>;
    export declare function join(list: List<string>): string;
    export declare function size(list: List<any>): number;
    export interface Request<Params = {}, Body = unknown> { param(): Params; body(): Body }
    export interface Body { text(): string }
    export declare function request(): Request;
    export declare function posted(): Request<{ id: string }, Body>;
    export declare function posting(): Request<{ id: string }, Body>;
    export declare function written(): Request<{}, unknown>;
    export declare function show(value: Request<{ id: string }, Body>): string;
    export interface Chain<T> { value(): T; next(): Chain<T>; }
    export declare function chain(): Chain<User>;
    export interface Growing<T> { depth(): number; wrap(): Growing<Growing<T>> }
    export declare function growing(): Growing<string>;
    export declare class Box<T> { static of<T>(value: T): Box<T>; static text(value: string): Box<string>; get(): T }
    export declare function box<T>(value: T): Box<T>;
    export declare function empty<T = string>(): Box<T | null>;
    export declare class Words<K extends string> { constructor(...words: K[]); list(): List<K>; other(): List<K extends "a" ? 1 : string> }
    export interface Setting<T> { value: T; label?: string }
    export declare function set(setting: Setting<string>): string;
    export declare function scale(setting: Setting<number>): number;`;
const code = `
    export class List { constructor(first) { this.items = first === undefined ? [] : [first]; } add(value) { this.items.push(value); return this; } at(index) { return this.items[index]; } count() { return this.items.length; } }
    export class Names extends List { joined() { return this.items.join("+"); } }
    export class Sorted extends List { least() { return Math.min(...this.items); } }
    export const names = () => new List("a").add("b"), more = () => new List("c"), numbers = () => new List(4), sorted = () => new Sorted(7).add(3);
    export const join = list => list.items.join(), size = list => list.items.length;
    const made = (param, body) => ({ param: () => param, body: () => body });
    export const request = () => made({}, 1), posted = () => made({ id: "p" }, { text: () => "body" }), posting = () => made({ id: "q" }, { text: () => "other" }), written = request;
    export const show = value => value.param().id + value.body().text();
    export const chain = () => { const own = { value: () => ({ name: () => "link" }), next: () => own }; return own; };
    const grown = depth => ({ depth: () => depth, wrap: () => grown(depth + 1) });
    export const growing = () => grown(1);
    export class Box { constructor(value) { this.value = value; } static of(value) { return new Box(value); } static text(value) { return new Box(value); } get() { return this.value; } }
    export const box = value => new Box(value), empty = () => new Box(null);
    export class Words { constructor(...words) { this.words = words; } list() { return new List(this.words[0]); } }
    export const set = ({ value, label }) => value + (label ?? "-"), scale = ({ value }) => value * 2;`;
const packages = { sample: { types, code }, second: {
    types: 'import { Box as Case, List } from "sample"; export type Words = List<string>; export declare function words(): Words; export declare function held(): Case<string>;',
    code: 'import { Box, List } from "sample"; export const words = () => new List("w"), held = () => new Box("h");' } };

const run = (source, expected) => exercise(built(packages, source, ["all"]), `assert.equal(api.all(), ${JSON.stringify(expected)});`);
const refused = (source, reject) => built(packages, source, null, { reject });

// The described classes by their name, with the texts of their members, and what is left out with its reason.
function described(names, members, at = project(packages)) {
    const answer = describe(at, Object.entries(names).map(([name, own]) => ({ library: find(name, at), names: own })), members), items = answer.flatMap(row => row.items);
    return { classes: Object.fromEntries(items.filter(item => item.members !== undefined).map(item => [item.name, item])), keys: new Map(items.map(item => [item.id, item.name])),
        texts: items.map(item => item.text), left: answer.flatMap(row => row.omitted).map(item => [item.name, item.reason]) };
}

test("the same types are one class, through each import and alias", () => run(`
    import { join, more, names, posted, posting, request, show, written } from "sample";
    import { held, words } from "second";
    export function all(): string {
        let list = names(); const first = join(list); list = more(); const second = join(list); list = words();
        let post = posted(); const shown = show(post); post = posting(); let plain = request(); plain = written();
        return \`\${first} \${second} \${join(list)} \${shown} \${show(post)} \${post.body().text()} \${held().get()}\`; }`, "a,b c w pbody qother other h"));

test("the bare name is the class for the defaults, else the bounds, else unknown, and has the constructor", () => run(`
    import { Box, List, Names, size } from "sample";
    export function all(): string { const list = new List(); list.add(Unknown.from("x")).add(Unknown.from(2)); const names = new Names(); names.add("n").add("m");
        return \`\${list.count()} \${size(list)} \${names.joined()} \${names.at(1) ?? "none"} \${Box.text("t").get()}\`; }`, "2 2 n+m m t"));

test("a base class has the types of the choice", () => run(`
    import { Names, join, sorted } from "sample";
    export function all(): string { const names = new Names(); names.add("n"); const list = sorted(); const base = list.asBase(); base.add(1);
        return \`\${join(names.asBase())} \${list.least() ?? 0} \${base.at(0) ?? 0}\`; }`, "n 1 7"));

test("a class that contains itself, and one that grows as far as it is described", () => run(`
    import { chain, growing } from "sample";
    export function all(): string { return \`\${chain().next().next().value().name()} \${growing().wrap().wrap().depth()}\`; }`, "link 3"));

test("a class for the bounds gives a choice for the bound", () => {
    run('import { Words, join } from "sample"; export function all(): string { return join(new Words("w").list()); }', "w");
    assert.deepEqual(described({ sample: ["Words"] }, ["other"]).left, [["other", "the result is List<K extends \"a\" ? 1 : string>, whose types the caller chooses"]]);
});

test("data with type parameters is made for each choice", () => run(`
    import { Setting_float64, Setting_string, scale, set } from "sample";
    function text(): Setting_string { let made = new Setting_string("v"); made.label = "l"; return made; }
    export function all(): string { return \`\${set(text())} \${scale(new Setting_float64(4))}\`; }`, "vl 8"));

test("two choices are two classes, without a conversion", () => {
    refused('import { join, names, numbers } from "sample"; export function main(): void { join(names()); join(numbers()); }', /List_float64/);
    refused('import { List, join, names } from "sample"; export function main(): void { join(names()); join(new List()); }', /List_string/);
    refused('import { List, names } from "sample"; export function main(): void { let list = new List(); list = names(); }', /List_string/);
});

test("a class for types that the caller would choose is left out", () => {
    refused('import { box } from "sample"; export function main(): void { box("a"); }', /LINK10 "box".*Box<T>, whose types the caller chooses/);
    refused('import { Box } from "sample"; export function main(): void { Box.of("a"); }', /LINK10 "Box\.of".*Box<T>, whose types the caller chooses/);
});

test("the names of the choices", () => {
    const { classes, left } = described({ sample: ["names", "numbers", "request", "posted", "written", "empty", "chain", "List", "size"], second: ["words", "held"] }, ["param", "body", "next", "get", "add"]);
    const natives = Object.fromEntries(Object.entries(classes).map(([name, item]) => [name, item.native]));
    assert.deepEqual(natives, { List_string: "List<string>", List_float64: "List<number>", Request: "Request", Request_object_Body: "Request<{ id: string; }, Body>", Box_union: "Box<string | null>",
        Chain_User: "Chain<User>", List: "List", Box_string: "Box<string>", Request_object_Body_param_result: "Request_object_Body_param_result", Body: "Body" });
    assert.deepEqual(left, []);
});

test("a class has the same key in whatever order the choices are described", () => {
    const one = described({ sample: ["names", "numbers", "List"] }, []), two = described({ sample: ["List", "numbers", "names", "Names"] }, ["asBase"]);
    const keys = ({ classes }) => ["List", "List_string", "List_float64"].map(name => classes[name].id);
    assert.deepEqual(keys(one), keys(two));
    assert.equal(new Set(keys(one)).size, 3);
});

test("reaching an application through a symlink preserves the identities of its classes", () => {
    const at = project(packages), link = join(project(), "linked");
    symlinkSync(at, link, "dir");
    const keys = folder => described({ sample: ["names", "numbers", "List"] }, [], folder).keys;
    assert.deepEqual(keys(link), keys(at));
});

test("a class that grows without an end stops with a reason", () => {
    const { classes, left } = described({ sample: ["growing"] }, ["wrap"]);
    assert.deepEqual(Object.keys(classes), [1, 2, 3, 4, 5].map(count => "Growing_".repeat(count) + "string"));
    assert.deepEqual(left, [["wrap", "the result is types inside of each other without an end"]]);
});
