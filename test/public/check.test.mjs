import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../cases/current.mjs";
import { projectOf, readCases } from "../cases/read.mjs";
import * as api from "@tsonic/host";

function check(text, bytes = 100000) {
    const project = api.createProject(false);
    api.limitSource(project, 1, bytes, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

test("a call without a project is a mistake of the caller", () => {
    for (const wrong of [null, undefined, {}]) assert.throws(() => api.checkSource(wrong), TypeError);
});

test("the installed package returns a program and describes its modules and exports", () => {
    const result = check("export function run(): int32 { return 42; }");
    assert.deepEqual([result.issue, result.limit, result.diagnostics], [null, null, []]);
    assert.ok(result.program);
    assert.deepEqual(api.programModules(result.program), [{ instance: "app", module: "entry.ts", path: "entry.ts" }]);
    assert.deepEqual(api.programEntries(result.program), [{ root: 0, name: "run" }]);
});

test("a source diagnostic and a resource refusal are different results", () => {
    const text = "export function run(): int32 { return false; }";
    const rejected = check(text);
    assert.deepEqual([rejected.issue, rejected.limit, rejected.program], [null, null, null]);
    assert.deepEqual(rejected.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
        [["BODY02", text.indexOf("false"), text.indexOf("int32")]]);
    const refused = check(text, text.length - 1);
    assert.deepEqual([refused.program, refused.issue, refused.diagnostics], [null, null, []]);
    assert.equal(refused.limit.dimension, "bytes");
});

test("a type mismatch covers the written value including grouping", () => {
    for (const body of ["return (false);", "return run((false));", "let k: int32 = (false); return 2;",
        "let k: int32; k = (false); return 1;"]) {
        const text = "export function run(x: int32): int32 { " + body + " }";
        const diagnostics = check(text).diagnostics;
        assert.deepEqual(diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [[body.includes("run(") ? "CALL03" : "BODY02", "(false)"]]);
    }
});

// A check of one module, whose other rows `state` adds.
function invalid(text, state) {
    const project = api.createProject(false);
    api.limitSource(project, 4, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    state(project);
    const { issue } = api.checkSource(project);
    return issue && [issue.code, issue.field, issue.item];
}

test("the text of a description declares what its row says, and has no code", () => {
    const run = "import { S } from \"files\";\nexport function run(): int32 { return 1; }";
    const head = "export declare class S implements ImplicitlyCopyable";
    const type = text => project => {
        api.mapModule(project, "app", "files", "sys", "files");
        api.describeModule(project, "sys", "files", "Files", "1");
        api.declareType(project, "S", "S", "S", text);
        api.stateFact(project, "S", "whole", 0, "category", "handle");
        api.stateContains(project, "S", "nothing", null, null);
    };
    assert.equal(invalid(run, type(head)), null);
    for (const text of ["export declare class T", "export class S"]) assert.deepEqual(invalid(run, type(text)), ["IN10", "declaration", "S"], text);
    for (const text of ["export declare class", "export declare function S(): void;", "const x = 1;", "export declare class S { }", "}"]) {
        assert.deepEqual(invalid(run, type(text)).filter((_, i) => i !== 1), ["IN10", "S"], text);
    }
    const item = (text, state = () => {}) => project => { type(head)(project); api.declareItem(project, "f", "f", "f", text); state(project); };
    for (const text of ["export const f: int32 = 1;", "export type f = int32;"]) assert.equal(invalid(run, item(text)), null, text);
    for (const text of ["export function f(): void {}", "function f(): void {}"]) assert.deepEqual(invalid(run, item(text)), ["IN10", "declaration", "f"], text);
    const plain = project => {
        api.stateFact(project, "f", "whole", 0, "fails", "no");
        api.stateRequires(project, "f", "whole", 0, "nothing", null);
        api.stateThread(project, "f", "any", 0);
    };
    const f = "export declare function f(): void;";
    assert.equal(invalid(run, item(f, plain)), null);
    assert.deepEqual(invalid(run, item(f, project => { plain(project); api.stateFact(project, "f", "whole", 0, "category", "handle"); })), ["IN10", "EXTERNAL02", "f"]);
    for (const wrong of [project => { api.stateFact(project, "S", "whole", 0, "fails", "no"); }, project => { api.stateThread(project, "S", "any", 0); }]) {
        assert.deepEqual(invalid(run, project => { type(head)(project); wrong(project); }), ["IN10", "EXTERNAL02", "S"]);
    }
});

test("a name in a rules file fits exactly one declaration without a body", () => {
    const text = `export declare class S { a(x: int32): void; a(x: string): void; b(): void; constructor(); }
export declare function b(): void;
export function code(): void {}
`;
    const named = name => invalid(text, project => { api.nameItems(project, "app", "entry.ts", text); api.nameItem(project, name, "i"); });
    for (const name of ["S", "S.a(int32)", "S.a( string )", "S.b", "S.b()", "S.constructor", "b"]) assert.equal(named(name), null, name);
    for (const name of ["S.c", "S.a", "S.a(boolean)", "T.b", "S.", ".b", "a", "code"]) assert.deepEqual(named(name), ["IN10", "name", "i"], name);
});

test("a finding about an item of a library shows the name that it has there", () => {
    const run = "import { Outer_start } from \"files\";\nexport function run(): void { Outer_start(() => {}); }";
    const project = text => {
        const project = api.createProject(false);
        api.limitSource(project, 4, 100000, 10000, 100);
        api.limitAnalysis(project, 128, 1000000, 100);
        api.limitEvaluation(project, 1000, 64, 10000);
        api.addModule(project, "app", "entry.ts", Buffer.from(run));
        api.addRoot(project, "app", "entry.ts");
        api.mapModule(project, "app", "files", "sys", "files");
        api.describeModule(project, "sys", "files", "Files", "1");
        api.declareItem(project, "1", "Outer_start", "Outer.start", text);
        api.stateFact(project, "1", "whole", 0, "fails", "no");
        api.stateRequires(project, "1", "whole", 0, "nothing", null);
        api.stateThread(project, "1", "any", 0);
        return api.checkSource(project);
    };
    const { diagnostics } = project("export declare function Outer_start(call: owned<() => void>): void;");
    assert.deepEqual(diagnostics.map(row => [row.code, row.spelling]), [["LINK10", "Outer.start"]]);
    const { issue } = project("export declare function Outer_start(call: Missing): void;");
    assert.deepEqual([issue.code, issue.field, issue.item, issue.native], ["IN10", "BIND02", "1", "Outer.start"]);
});

test("a limit that is reached in a text of code has the place in the text", async () => {
    const [{ content }] = (await readCases()).filter(({ name }) => name === "code/text-positions:two-wrappers-behind-astral-text");
    const [finding] = content.refused;
    const { limit } = api.checkSource(build(api, projectOf({ ...content, limits: { diagnostics: 0 } })));
    assert.deepEqual([limit.dimension, limit.operation], ["diagnostics", "BIND04"]);
    const [{ start, end, text }] = limit.trail;
    assert.deepEqual([start, end], [finding.start, finding.end]);
    assert.deepEqual([text.text.slice(text.start, text.end), text.start, text.end], ["absent", 28, 34]);
});
