import assert from "node:assert/strict";
import { test } from "node:test";

export function nameQueries(client, compile) {
    test("the four name styles share word boundaries and keep leading underscores", () => {
        for (const [source, ...expected] of [
            ["HTTPServer", "HttpServer", "httpServer", "http_server", "HTTP_SERVER"],
            ["userID", "UserId", "userId", "user_id", "USER_ID"],
            ["utf8Text", "Utf8Text", "utf8Text", "utf8_text", "UTF8_TEXT"],
            ["BTreeMap", "BTreeMap", "bTreeMap", "btree_map", "BTREE_MAP"],
            ["B_TreeMap", "BTreeMap", "bTreeMap", "b_tree_map", "B_TREE_MAP"],
            ["__the--URL.index_2", "__TheUrlIndex2", "__theUrlIndex2", "__the_url_index_2", "__THE_URL_INDEX_2"],
            ["__a__b_", "__AB", "__aB", "__a_b", "__A_B"],
            ["π_𐐀_name", "π𐐀Name", "π𐐀Name", "π_𐐀_name", "π_𐐀_NAME"],
            ["_", "_", "_", "_", "_"],
            ["", "", "", "", ""],
        ]) {
            assert.deepEqual([...client().nameStyles(source)], expected, source);
        }
    });

    test("logical paths, declarations and argument names survive selection", () => {
        assert.deepEqual([...client().packagePaths()], ["@tsonic/common", "lib_2", "lib_2", "lib_3", "lib_4", "lib_1"]);
        const files = {
            "a/leaf.ts": "type Line = {key: string}; export function line(): Line {return {key:'one'};}",
            "b/leaf.ts": "export function pair(): {qty: int32, amount: int32} {return {qty:3, amount:5};}",
            "box.ts":
                "class Box<T> { constructor() {} } function wrap<T>(x: T): Box<T> {return new Box<T>();} export function box(): Box<int32> {return wrap<int32>(2);}",
        };
        const names = () => [...client().outputNames(compile(files, Object.keys(files)).program)];
        const actual = names();
        assert.deepEqual(names(), actual);
        assert.deepEqual(actual.slice(0, 5), ["app/a/leaf", "line", "Line", "Line", "app/a/leaf"]);
        const pair = "Record_amount_qty";
        assert.deepEqual(actual.slice(5, 10), ["app/b/leaf", "pair", pair, pair, ""]);
        assert.deepEqual(actual.slice(10, 15), ["app/box", "box", "Box", "Box_int32", "app/box"]);
        assert.ok(actual.includes("wrap_int32"));
        assert.equal(actual.at(-1), "count_2");
    });

    function importNames(program) {
        const rows = client().importNames(program);
        const results = [];
        for (let i = 0; i < rows.length; i += 4) {
            results.push(rows.slice(i, i + 4).join(":"));
        }
        return results;
    }

    test("named imports keep the consuming file's spelling through re-exports and overloads", () => {
        const files = {
            "origin.ts": [
                "export function size(x: int32): int32 {return x;}",
                "export function size(x: boolean): int32 {return x ? 1 : 0;}",
                "export const amount: int32 = 3;",
            ].join("\n"),
            "mid.ts": 'export { size as extent, amount } from "./origin.ts";',
            "a.ts": 'import { extent as measure, amount as base } from "./mid.ts"; export function a(): int32 {return measure(base) + measure(true);}',
            "b.ts": 'import { extent } from "./mid.ts"; export function b(): int32 {return extent(false);}',
        };
        assert.deepEqual(
            importNames(compile(files, ["b.ts", "a.ts"]).program).sort(),
            [
                "a:type:-:plain",
                "a:size:measure:renamed",
                "a:size:measure:renamed",
                "a:amount:base:renamed",
                "b:type:-:plain",
                "b:size:extent:plain",
                "b:size:extent:plain",
            ].sort(),
        );
    });

    test("an explicit import rename wins over an unrenamed import and then the first rename wins", () => {
        const files = {
            "source.ts": "export function size(): int32 {return 2;}",
            "entry.ts":
                'import {size, size as measure, size as another} from "./source.ts"; export function run(): int32 {return size() + measure() + another();}',
        };
        assert.deepEqual(importNames(compile(files).program), ["run:type:-:plain", "run:size:measure:renamed"]);
    });

    test("type imports name a class application or its closed alias only in the consuming file", () => {
        const files = {
            "source.ts":
                "export class Box<T> {constructor(){}} export type NumberBox = Box<int32>; export function make(): NumberBox {return new Box<int32>();}",
            "a.ts": 'import type {Box as Package} from "./source.ts"; import {make} from "./source.ts"; export function one(): Package<int32> {return make();}',
            "b.ts": 'import type {NumberBox as LocalBox} from "./source.ts"; import {make} from "./source.ts"; export function two(): LocalBox {return make();}',
            "d.ts": 'import type {Box} from "./source.ts"; import {make} from "./source.ts"; export function four(): Box<int32> {return make();}',
            "c.ts": 'import * as source from "./source.ts"; export function three(): source.NumberBox {return source.make();}',
        };
        assert.deepEqual(
            importNames(compile(files, ["a.ts", "b.ts", "c.ts", "d.ts"]).program).sort(),
            [
                "one:type:Package:renamed",
                "one:make:make:plain",
                "two:type:LocalBox:renamed",
                "two:make:make:plain",
                "three:type:-:plain",
                "four:type:Box:plain",
                "four:make:make:plain",
            ].sort(),
        );
    });

    function closedClassNames(files, roots = ["entry.ts"]) {
        const program = compile({ "id.ts": "export class Id<T> { constructor() {} }", ...files }, roots).program;
        const rows = client().outputNames(program);
        const output = {};
        for (let i = 0; i < rows.length && rows[i].startsWith("app/"); i += 5) {
            output[rows[i + 1]] = [rows[i + 2], rows[i + 3], rows[i + 4]];
        }
        return output;
    }

    test("a closed class alias names both the alias and an expanded application", () => {
        const names = closedClassNames({
            "entry.ts": [
                'import { Id } from "./id.ts";',
                "class Slot { constructor() {} }",
                "type SlotId = Id<Slot>;",
                "export function spelled(): SlotId { return new Id<Slot>(); }",
                "export function direct(): Id<Slot> { return new Id<Slot>(); }",
            ].join("\n"),
        });
        assert.deepEqual(names.spelled, ["SlotId", "SlotId", "app/entry"]);
        assert.deepEqual(names.direct, names.spelled);
    });

    test("two local declarations of one application leave its nominal name and home", () => {
        const names = closedClassNames({
            "entry.ts":
                'import {Id} from "./id.ts"; type Zed = Id<int32>; type Alpha = Zed; export function read(): Alpha {return new Id<int32>();}',
        });
        assert.deepEqual(names.read, ["Id", "Id_int32", "app/id"]);
    });

    test("a public and a private alias still make two declarations", () => {
        const names = closedClassNames({
            "entry.ts":
                'import {Id} from "./id.ts"; type Hidden = Id<int32>; export type LocalId = Hidden; export function read(): Hidden {return new Id<int32>();}',
        });
        assert.deepEqual(names.read, ["Id", "Id_int32", "app/id"]);
    });

    test("a sole private application alias stays in its module and an exported one can cross it", () => {
        const files = {
            "id.ts": "export class Id<T> { constructor() {} }",
            "model.ts": [
                'import {Id} from "./id.ts";',
                "type Local = Id<int32>;",
                "export type Public = Id<boolean>;",
                "export function local(): Local {return new Id<int32>();}",
            ].join("\n"),
            "entry.ts": [
                'import {Id} from "./id.ts";',
                'import {local, type Public as Flag} from "./model.ts";',
                "export function outside(): Id<int32> {return local();}",
                "export function flag(): Flag {return new Id<boolean>();}",
            ].join("\n"),
        };
        const names = roots => [...client().applicationAliases(compile(files, roots).program)];
        assert.deepEqual(names(["entry.ts"]), ["", "Public"]);
        assert.deepEqual(names(["model.ts"]), ["Local"]);
    });

    test("re-exporting one declaration does not create a second application alias", () => {
        const files = {
            "id.ts": "export class Id<T> { constructor() {} } export type Token = Id<int32>;",
            "entry.ts":
                'import {Id} from "./id.ts"; export type {Token} from "./id.ts"; export function read(): Id<int32> {return new Id<int32>();}',
        };
        assert.deepEqual([...client().applicationAliases(compile(files, ["entry.ts"]).program)], ["Token"]);
    });

    test("a closed interface application can use its one local alias", () => {
        const files = {
            "entry.ts":
                "interface Read<T> {read(): T;} type Flag = Read<boolean>; export function echo(input: owned<Flag>): Flag {return move(input);}",
        };
        assert.deepEqual([...client().applicationAliases(compile(files, ["entry.ts"]).program)], ["Flag"]);
    });

    test("a third declaration cannot make an ambiguous application unique again", () => {
        const files = {
            "entry.ts":
                "class Id<T> {constructor() {}} type A = Id<int32>; type B = A; type C = B; export function read(): C {return new Id<int32>();}",
        };
        assert.deepEqual([...client().applicationAliases(compile(files, ["entry.ts"]).program)], [""]);
    });

    test("the same alias in two modules names distinct closed classes at their own homes", () => {
        const names = closedClassNames(
            {
                "a.ts": 'import {Id} from "./id.ts"; type ScopeId = Id<int32>; export function one(): ScopeId {return new Id<int32>();}',
                "b.ts": 'import {Id} from "./id.ts"; type ScopeId = Id<boolean>; export function two(): ScopeId {return new Id<boolean>();}',
            },
            ["b.ts", "a.ts"],
        );
        assert.deepEqual(names.one, ["ScopeId", "ScopeId", "app/a"]);
        assert.deepEqual(names.two, ["ScopeId", "ScopeId", "app/b"]);
    });

    test("ambiguous aliases leave the nominal spelling in either root order", () => {
        const files = {
            "a.ts": 'import {Id} from "./id.ts"; type FirstId = Id<int32>; export function one(): FirstId {return new Id<int32>();}',
            "b.ts": 'import {Id} from "./id.ts"; type OtherId = Id<int32>; export function two(): OtherId {return new Id<int32>();}',
        };
        for (const roots of [
            ["b.ts", "a.ts"],
            ["a.ts", "b.ts"],
        ]) {
            const names = closedClassNames(files, roots);
            assert.deepEqual(names.one, ["Id", "Id_int32", "app/id"]);
            assert.deepEqual(names.two, names.one);
        }
    });
}
