import { test } from "node:test";
import assert from "node:assert/strict";
import { policy, dependencies } from "../src/policy.mjs";
import { tree } from "../src/tree.mjs";
const table = "| Folder | May use |\n| --- | --- |\n";
function group(design, source = design, name = "shared") {
    return { name, design: tree(new Map(design)), source: tree(new Map(source)), hld: table + "| . | |" };
}
const files = text => [["item.ts", text]];
const errors = (...components) => [...policy(components).values()].flatMap(r => r.findings.map(f => f.rule));

test("class text covers a constructor and plain accessors, migration counts per file", () => {
    const item = "export class C { constructor() {} get id(): int32 {return this.n;} private n:int32; }";
    assert.deepEqual(errors(group(files("/** [lld] Holds an id. */\n" + item))), []);
    assert.deepEqual(errors(group(files("// [lld] id: c\n" + item))), [6, 6, 6]);
    assert.deepEqual(errors(group(files("// [lld] Holds an id.\n" + item.replace("this.n", "run()")))), [6]);
    const moved = policy([group(files(item))], true).get("shared");
    assert.deepEqual(moved.findings, []);
    assert.equal(moved.counts.get("item.ts"), 3);
});
test("ids are unique and local citations and references into shared must resolve", () => {
    const id = "/** [lld] The rule.\n * id: loan.storage\n */\nexport class A {}";
    const reference = ref => files("// [lld] See storage.\n// [lld] cites: " + ref + "\nexport class B {}");
    const shared = group(files(id));
    assert.deepEqual(errors(shared, group(reference("shared#loan.storage"), undefined, "js")), []);
    assert.deepEqual(errors(shared, group(reference("shared#missing"), undefined, "js")), [7]);
    assert.deepEqual(errors(group(files(id + "\n" + id.replace("A", "B")))), [7]);
    assert.deepEqual(errors(group(reference("missing"))), [7]);
    assert.deepEqual(errors(group(files(id + "\n" + reference("loan.storage")[0][1]))), []);
});
test("folder table owns private imports, re-exports, longest prefixes and unused grants", () => {
    const code = tree(
        new Map([
            ["a/run.ts", 'import {x} from "../b/file";'],
            ["b/file.ts", "export const x=0;"],
            ["a/n/private.ts", 'export {x} from "../../b/file";'],
        ]),
    );
    const rows = table + "| a | b |\n| a/n | b |\n| b | |";
    assert.deepEqual(dependencies(code, rows), []);
    for (const bad of [
        rows.replace("a/n | b", "a/n | "),
        rows + "\n| missing | |",
        rows.replace("b | |", "b | a |"),
        undefined,
    ]) {
        assert.ok(dependencies(code, bad).some(f => f.rule === 8));
    }
    assert.deepEqual(dependencies(code, undefined, true), []);
});
test("onlyFor follows an alias through a permitted barrel", () => {
    const code = [
        ["a.ts", "export class A {}"],
        ["ok/index.ts", 'export { A as B } from "../a";'],
        ["ok/use.ts", 'import {B as C} from "./index"; function f(x:C){}'],
    ];
    function inspect(where, extra = []) {
        const source = [...code, ...extra];
        const design = source.map(([file, text]) => [
            file,
            "// [lld] Rule.\n" + (file === "a.ts" ? "// [lld] onlyFor: " + where + "\n" : "") + text,
        ]);
        return errors(group(design, source));
    }
    assert.deepEqual(inspect("ok"), []);
    assert.deepEqual(inspect("ok/index.ts, ok/use.ts"), []);
    assert.deepEqual(inspect("ok, gone"), [9]);
    assert.deepEqual(inspect("ok", [["elsewhere.ts", 'import {B} from "./ok/index"; function f(x:B){}']]), [9]);
});
