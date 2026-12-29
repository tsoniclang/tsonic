import { models } from "../src/verify.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { plain, policy, newTexts, dependencies } from "../src/policy.mjs";
import { tree } from "../src/tree.mjs";
const table = "| Folder | May use |\n| --- | --- |\n";
function group(design, source = design, name = "shared") {
    return { name, design: tree(new Map(design)), source: tree(new Map(source)), hld: table + "| . | |" };
}
const files = text => [["item.ts", text]];
const errors = (...components) => [...policy(components).values()].flatMap(r => r.findings.map(f => f.rule));

test("a direct field getter is plain but the compiler rejects accessor syntax in a design", () => {
    const item = "export class C { constructor() {} get id(): int32 {return this.n;} private n:int32; }";
    const getter = text => group(files(text)).design.parsed.get("item.ts").statements[0].members[1];
    assert.equal(plain(getter(item)), true);
    assert.equal(plain(getter(item.replace("this.n", "run()"))), false);
    assert.throws(() => newTexts(group(files(item)), [group([])]), /item\.ts:1 <file> rule 1 SYN03/);
});

test("only a new file or public declaration needs text, including in a design-only commit", () => {
    const item = "export class C { constructor() {} id(): int32 {return this.n;} private n:int32; }";
    const fresh = (text, source = files(text)) =>
        newTexts(group(files(text), source), [group([])]).map(f => f.declaration);
    const documented = "// [lld] Owns identity.\n" + item.replace("id()", "\n// [lld] Returns the identifier.\nid()");
    assert.deepEqual(fresh(documented), []);
    assert.deepEqual(fresh("// [lld] Owns identity.\n" + item), ["C.id"]);
    assert.deepEqual(fresh("// [lld] id: c\n" + item), ["<file>", "C", "C.constructor", "C.id"]);
    assert.deepEqual(fresh('import { x } from "./other";\n' + documented), ["<file>"]);
    assert.deepEqual(fresh("export function f():void{}", []), ["<file>", "f"]);
    const old = group(files(item));
    assert.deepEqual(errors(old), []);
    assert.deepEqual(newTexts(old, [group([], files(item))]), []);
    assert.deepEqual(
        newTexts(group(files(item + " export class Added {}")), [old]).map(f => f.declaration),
        ["Added"],
    );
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

test("onlyFor rejects indirect exports and follows a shared declaration into a writer", () => {
    const code = new Map([
        ["a.ts", "export class A {}"],
        ["ok/barrel.ts", 'export {A as B} from "../a";'],
    ]);
    const design = new Map(code).set("a.ts", "// [lld] onlyFor: ok\nexport class A {}");
    const shared = group(design, code);
    const writer = new Map([["use.ts", 'import { B as Alias } from "@ok/barrel"; function use(x:Alias){}']]);
    const js = { name: "js", source: tree(writer, code), design: tree(writer, design) };
    const findings = policy([shared, js], true).get("js").findings;
    assert.deepEqual(
        findings.map(f => f.rule),
        [9],
    );
    const star = group(design, new Map(code).set("wrong.ts", 'export * from "./ok/barrel";'));
    assert.deepEqual(
        policy([star], true)
            .get("shared")
            .findings.map(f => f.rule),
        [9],
    );
});

test("self-build platform aliases name shared folders only inside shared", () => {
    const source = tree(
        new Map([
            ["platform/bits.ts", "export class Bits {}"],
            ["platform/self/format.ts", 'import {Bits} from "@platform/bits";'],
        ]),
    );
    const empty = table + "| platform | |\n| platform/self | |";
    assert.deepEqual(
        dependencies(source, empty, false, { name: "shared" }).map(f => f.rule),
        [8],
    );
    assert.deepEqual(
        dependencies(source, empty.replace("self | |", "self | platform |"), false, { name: "shared" }),
        [],
    );
    assert.deepEqual(dependencies(source, empty), []);
});

test("only the supplied writer formatter crosses the folder boundary without a grant", () => {
    const rows = table + "| src | |\n| src/printer | |";
    function issues(name, request, local = false, hld = rows) {
        const files = new Map([
            ["src/index.ts", "export class Entry {}"],
            ["src/printer/code.ts", 'export { decimal } from "' + request + '";'],
        ]);
        if (local) {
            files.set("src/platform/format.ts", "export function decimal(): void {}");
        }
        return dependencies(tree(files), hld, false, { name, grouped: true }).map(f => f.rule);
    }
    for (const name of ["js", "rust", "mojo", "csharp"]) {
        assert.deepEqual(issues(name, "../platform/format.js"), []);
        assert.deepEqual(issues(name, "../platform/format.js", true), [8]);
        assert.deepEqual(issues(name, "../index.js"), [8]);
        assert.deepEqual(issues(name, "../platform/other.js"), [8]);
        assert.deepEqual(issues(name, "../../platform/format.js"), [8]);
    }
    assert.deepEqual(issues("command", "../platform/format.js"), [8]);
    assert.deepEqual(issues("shared", "../platform/format.js"), [8]);
    const granted = rows.replace("printer | |", "printer | src |");
    assert.deepEqual(issues("js", "../platform/format.js", false, granted), [8]);
    assert.deepEqual(issues("js", "../platform/format.js", true, granted), []);
});

test("the folder table has one owner across the entrance and its subjects", () => {
    const code = tree(new Map([["root.ts", ""]]));
    const hld = new Map([
        ["HLD.md", "[Modules](hld/modules.md)"],
        ["hld/modules.md", table + "| . | |"],
    ]);
    assert.deepEqual(dependencies(code, hld), []);
    hld.set("hld/modules.md", table + "| . | missing |");
    const [finding] = dependencies(code, hld);
    assert.equal(finding.file, "hld/modules.md");
    assert.equal(finding.line, 3);
    hld.set("HLD.md", table + "| . | |");
    assert.match(dependencies(code, hld)[0].problem, /expected one/);
});

test("a command restriction follows the command alias even when shared has the same subpath", () => {
    const source = new Map([
        ["answer.ts", "export class Answer {}"],
        ["private/use.ts", "export const n = 1;"],
    ]);
    const design = new Map(source).set("answer.ts", "// [lld] onlyFor: private\nexport class Answer {}");
    const shared = new Map([["command/answer.ts", "export class Answer {}"]]);
    const writer = new Map([
        ["test.ts", 'import {Answer as Item} from "@command/answer"; export function use(x:Item){}'],
    ]);
    const inputs = [
        { name: "shared", source: shared, design: shared },
        { name: "writer", source: writer, design: writer },
    ];
    const check = () =>
        policy(models(inputs), true)
            .get("writer")
            .findings.map(f => f.rule);
    assert.deepEqual(check(), []);
    inputs.push({ name: "command", source, design });
    assert.deepEqual(check(), [9]);
});
