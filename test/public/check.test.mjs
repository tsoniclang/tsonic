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

test("compareExchange checks two values of the cell type and returns that type", () => {
    for (const type of ["boolean", "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64"]) {
        const result = check(`import { Atomic } from "lang:threads";\nexport function claim(cell: Atomic<${type}>, from: ${type}, to: ${type}): ${type} {
            return cell.compareExchange(from, to);
        }`);
        assert.deepEqual(result.diagnostics, [], type);
        assert.ok(result.program, type);
    }
    for (const [args, code] of [["", "CALL02"], ["0", "CALL02"], ["0, 1, 2, 0, 0", "CALL02"],
        ["false, 1", "BODY02"], ["0, false", "BODY02"]]) {
        const result = check(`import { Atomic } from "lang:threads";\nexport function claim(cell: Atomic<int32>): int32 { return cell.compareExchange(${args}); }`);
        assert.equal(result.program, null);
        assert.deepEqual(result.diagnostics.map(d => d.code), [code], args);
    }
});

test("a call without a project is a mistake of the caller", () => {
    for (const wrong of [null, undefined, {}]) assert.throws(() => api.checkSource(wrong), TypeError);
});

test("a project copy has the same input fields and needs no original object identity", () => {
    const project = projectOf({ library: true, source: "export function run(): int32 { return 7; }" });
    for (const copied of [false, true]) {
        const input = build(api, project);
        const result = api.checkSource(copied ? { ...input } : input);
        assert.ok(result.program);
        assert.deepEqual(api.programEntries(result.program), [{ root: 0, name: "run" }]);
    }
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
function described(text, state) {
    const project = api.createProject(false);
    api.limitSource(project, 4, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    state(project);
    return api.checkSource(project);
}

function invalid(text, state) {
    const { issue } = described(text, state);
    return issue && [issue.code, issue.field, issue.item];
}

test("common public forms follow native types through resolved signatures and re-exports", () => {
    const prefix = 'import type { Native } from "system";\n';
    function checkForm(source, shared, pass = false) {
        const text = pass ? 'export { echo as publicEcho } from "./inner";' : prefix + source;
        return described(text, p => {
            if (shared) api.shareModule(p);
            if (pass) api.addModule(p, "app", "inner.ts", Buffer.from(prefix + source));
            api.mapModule(p, "app", "system", "sys", "m");
            api.describeModule(p, "sys", "m", "system", "1");
            api.declareType(p, "N", "Native", "Native", "export declare class Native implements ImplicitlyCopyable");
            api.stateFact(p, "N", "whole", 0, "category", "handle");
        });
    }
    const echo = "export function echo(x: Native): Native { return x; }";
    const cases = [
        echo,
        "export type Alias = Native;",
        "export interface Holder { value(): Native; }",
        "export class Box { value: Native | null; constructor() { this.value = null; } }",
        "export class Box { constructor(value: Native) {} }",
        "export class Box { value(): Native | null { return null; } }",
        "export interface View<T = Native> { size(): int32; }",
        "export function apply(f: (x: Native) => void): void {}",
        "class Item { next(): Item { return new Item(); } payload(): Native | null { return null; } } export function item(): Item { return new Item(); }",
    ];
    for (const source of cases) {
        const ordinary = checkForm(source, false);
        assert.ok(ordinary.program, source + JSON.stringify([ordinary.issue, ordinary.diagnostics]));
        const result = checkForm(source, true);
        assert.deepEqual(result.diagnostics.map(d => [d.code, d.related.length]), [["LINK08", 1]], source);
        assert.equal(result.program, null);
    }
    const forwarded = checkForm(echo, true, true);
    assert.deepEqual(forwarded.diagnostics.map(d => d.code), ["LINK08"]);
    for (const source of [
        "export class Box { private value: Native | null; constructor() { this.value = null; } }",
        "export function work(): void { const local: Native | null = null; }",
        "export class Link { next(): Link { return new Link(); } }",
    ]) {
        const result = checkForm(source, true);
        assert.ok(result.program, source + JSON.stringify([result.issue, result.diagnostics]));
    }
});

test("the text of a description declares what its row says, and has no code", () => {
    const run = "import { S } from \"files\";\nexport function run(): int32 { return 1; }";
    const head = "export declare class S implements ImplicitlyCopyable";
    const type = text => project => {
        api.mapModule(project, "app", "files", "sys", "files");
        api.describeModule(project, "sys", "files", "Files", "1");
        api.declareType(project, "S", "S", "S", text);
        api.stateFact(project, "S", "whole", 0, "category", "handle");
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
    const { limit } = api.checkSource(build(api, projectOf({ ...content, ambient: { app: ["lang:comptime", "lang:numbers"] }, limits: { diagnostics: 0 } })));
    assert.deepEqual([limit.dimension, limit.operation], ["diagnostics", "BIND04"]);
    const [{ start, end, text }] = limit.trail;
    assert.deepEqual([start, end], [finding.start, finding.end]);
    assert.deepEqual([text.text.slice(text.start, text.end), text.start, text.end], ["absent", 28, 34]);
});

test("a zero significand admits either exponent letter but no extra integer digit", () => {
    for (const value of ["0e2", "-0E+1", "0.0e-2", "00e2", "-01.2", "0e"]) {
        const result = described('import {f} from "m"; export function run():void { f(0.0); }', p => {
            api.describeModule(p, "lib", "m", "m", "v");
            api.declareItem(p, "f", "f", "f", "export declare function f(x:float64):void;");
            api.stateThread(p, "f", "any", 0);
            api.stateRequires(p, "f", "whole", 0, "nothing", null);
            api.stateNumber(p, "f", 0, value);
            api.mapModule(p, "app", "m", "lib", "m");
        });
        if (["0e2", "-0E+1", "0.0e-2"].includes(value)) assert.ok(result.program, value);
        else {
            const { code, field, item } = result.issue;
            assert.deepEqual([code, field, item], ["IN10", "values", "f"], value);
        }
    }
});

test("JavaScript cannot pass invalid counts, positions or truth values through a description", () => {
    const issue = provide => invalid("export function run():void {}", p => {
        api.describeModule(p, "lib", "m", "m", "v");
        api.declareItem(p, "f", "f", "f", "export declare function f(x:boolean):void;");
        api.stateRequires(p, "f", "whole", 0, "nothing", null);
        api.omitItem(p, "g", null, "g", 1, "other overload");
        provide(p);
    });
    for (const n of [-1, 0.5, NaN, Infinity, 2 ** 32, "0"]) {
        assert.deepEqual(issue(p => api.omitItem(p, "h", null, "h", n, "reason")), ["IN10", "count", "h"]);
        assert.deepEqual(issue(p => api.omittedKind(p, "g", n, "truth")), ["IN10", "input", "g"]);
        assert.deepEqual(issue(p => api.omittedInput(p, "g", n, "boolean")), ["IN10", "input", "g"]);
        assert.deepEqual(issue(p => api.stateTruth(p, "f", n, true)), ["IN10", "values", "f"]);
        assert.deepEqual(issue(p => api.stateThread(p, "f", "input", n)), ["IN10", "thread", "f"]);
    }
    for (const value of [0, 1, null, "false"]) {
        assert.deepEqual(issue(p => api.stateTruth(p, "f", 0, value)), ["IN10", "values", "f"]);
        assert.deepEqual(issue(p => {
            api.omittedKind(p, "g", 0, "truth");
            api.stateTruth(p, "g", 0, value);
        }), ["IN10", "values", "g"]);
    }
});

test("nameItems always checks text and only resolves names in files reached for parsing", () => {
    const row = (used, text, name) => {
        const root = (used ? 'import {g} from "./misc"; ' : "") + "export function run():void {}";
        const file = "export declare function g():void;";
        return described(root, p => {
            api.addModule(p, "app", "misc.ts", Buffer.from(file));
            api.nameItems(p, "app", "misc.ts", file + text);
            api.nameItem(p, name, "g");
            api.stateThread(p, "g", "any", 0);
            api.stateRequires(p, "g", "whole", 0, "nothing", null);
        });
    };
    for (const used of [false, true]) {
        const { code, field, module } = row(used, " ", "g").issue;
        assert.deepEqual([code, field, module], ["IN10", "text", "misc.ts"]);
        assert.ok(row(used, "", "g").program);
    }
    assert.ok(row(false, "", "h").program);
    assert.equal(row(true, "", "h").issue.field, "name");
});

test("an Unknown argument rules out none of the omitted kinds", () => {
    for (const type of ["Unknown", "boolean", "string"]) {
        for (const kind of ["text", "number", "truth", "list", "function", "object", "null"]) {
            const text = `import { Unknown } from "lang:interop"; import {f} from "m"; export function run(x:${type}):void { f(x); }`;
            const result = described(text, p => {
                api.describeModule(p, "lib", "m", "m", "v");
                api.declareItem(p, "f", "f", "f", `export declare function f(x:${type}):void;`);
                api.stateThread(p, "f", "any", 0);
                api.stateRequires(p, "f", "whole", 0, "nothing", null);
                api.omitItem(p, "other", null, "f", 1, "other overload");
                api.omittedKind(p, "other", 0, kind);
                api.mapModule(p, "app", "m", "lib", "m");
            });
            if (type === "Unknown" || kind === (type === "boolean" ? "truth" : "text")) {
                assert.deepEqual(result.diagnostics.map(d => [d.code, d.reason]), [["LINK10", "other overload"]], type + " " + kind);
            } else assert.ok(result.program, type + " " + kind);
        }
    }
});

test("a nonempty callback statement needs a time on an input or a result place", () => {
    for (const subject of ["input", "result"]) {
        const input = subject === "input";
        const declaration = input ? "export declare function f(c: owned<() => void>): void;"
            : "export declare function f(): (c: owned<() => void>) => void;";
        for (const library of [true, false]) {
            const row = (times, used = false) => {
                const head = library ? 'import { f } from "m";' : declaration;
                const call = input ? "f(() => {});" : "f()(() => {});";
                const text = head + " export function run(): void { " + (used ? call : "") + " }";
                return described(text, p => {
                    if (library) {
                        api.describeModule(p, "lib", "m", "m", "v");
                        api.declareItem(p, "f", "f", "f", declaration);
                        api.mapModule(p, "app", "m", "lib", "m");
                    } else {
                        api.nameItems(p, "app", "entry.ts", text);
                        api.nameItem(p, "f", "f");
                    }
                    api.stateThread(p, "f", "any", 0);
                    api.stateRequires(p, "f", "whole", 0, "nothing", null);
                    api.stateFact(p, "f", subject, 0, "accepts", "native");
                    for (const word of times) api.stateCalls(p, "f", subject, 0, word);
                });
            };
            for (const words of [["foreign"], ["overlapping"], ["repeated"], ["repeated", "foreign"]]) {
                const { issue, diagnostics } = row(words);
                if (library) assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "EXTERNAL02", "f"]);
                else assert.deepEqual(diagnostics.map(d => d.code), ["EXTERNAL02"]);
            }
            for (const words of [["never"], ["during", "repeated"], ["overlapping", "later"]]) assert.ok(row(words, true).program);
            assert.ok(row(["during", "foreign"]).program);
            const used = row(["during", "foreign"], true);
            // Part 9 checks a single owned operation at the transfer. A returned function has no such proof.
            if (input) assert.ok(used.program);
            else assert.deepEqual(used.diagnostics.map(d => d.code), ["LINK10"]);
            assert.deepEqual(row(["during", "repeated", "foreign"], true).diagnostics.map(d => d.code), ["LINK10"]);
        }
    }
});

test("only position zero names the whole declaration or its receiver", () => {
    const row = (field, position) => described("export function run():void {}", p => {
        api.describeModule(p, "lib", "m", "m", "v");
        api.declareType(p, "X", "X", "X", "export declare class X implements ImplicitlyCopyable");
        api.declareMember(p, "g", "g", "g(): void;");
        api.stateThread(p, "g", "any", 0);
        api.stateRequires(p, "g", "whole", 0, "nothing", null);
        if (field === "category" && position !== 0) api.stateFact(p, "X", "whole", 0, "category", "owner");
        api.stateFact(p, "X", "whole", field === "category" ? position : 0, "category", "handle");
        if (field === "escapes") api.stateFact(p, "g", "receiver", position, field, "no");
        if (field === "identity" || field === "shareable") api.stateFact(p, "X", "whole", position, field, "yes");
    });
    for (const field of ["category", "identity", "shareable", "escapes"]) {
        assert.ok(row(field, 0).program, field);
        const issue = row(field, 1).issue;
        assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", field, field === "escapes" ? "g" : "X"]);
    }
});

test("the item form and its statements match the declaration", () => {
    const row = (text, type, fact) => described("export function run():void {}", p => {
        api.describeModule(p, "lib", "m", "m", "v");
        if (type) api.declareType(p, "X", "X", "X", text);
        else api.declareItem(p, "X", "X", "X", text);
        if (fact) api.stateFact(p, "X", "whole", 0, "category", "handle");
    });
    const head = "export declare class X implements ImplicitlyCopyable";
    assert.ok(row(head, true, true).program);
    for (const text of [head, "export interface X"]) {
        const issue = row(text + " {}", false, text === head).issue;
        assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "declaration", "X"]);
    }
    for (const text of ["export type X = int32;", "export const X: int32 = 1;", "export interface X"]) {
        const type = text.includes("interface");
        assert.ok(row(text, type, false).program, text);
        const issue = row(text, type, true).issue;
        assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "declaration", "X"], text);
    }
});

test("an interface requirement permits only an explicit text condition", () => {
    const row = condition => described("export function run():void {}", p => {
        api.describeModule(p, "lib", "m", "m", "v");
        api.declareType(p, "X", "X", "X", "export interface X");
        api.declareMember(p, "g", "g", "g(): void;");
        if (condition === "text") api.stateRequires(p, "g", "whole", 0, "text", "must be ready");
        if (condition === "nothing") api.stateRequires(p, "g", "whole", 0, "nothing", null);
        if (condition === "fails") api.stateFact(p, "g", "whole", 0, "fails", "no");
    });
    for (const condition of [null, "text"]) assert.ok(row(condition).program);
    for (const condition of ["nothing", "fails"]) {
        const issue = row(condition).issue;
        assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "declaration", "g"]);
    }
});

test("explicit overlap contradicts mut callbacks even when another fact would refuse use", () => {
    for (const subject of ["input", "result"]) {
        const input = subject === "input";
        const declaration = input ? "export declare function f(c: mut<() => void>): void;"
            : "export declare function f(): (c: mut<() => void>) => void;";
        const row = (words, accepts) => described("export function run():void {}", p => {
            api.describeModule(p, "lib", "m", "m", "v");
            api.declareItem(p, "f", "f", "f", declaration);
            api.stateThread(p, "f", "any", 0);
            api.stateRequires(p, "f", "whole", 0, "nothing", null);
            if (input) api.stateFact(p, "f", subject, 0, "escapes", "no");
            if (accepts !== null) api.stateFact(p, "f", subject, 0, "accepts", accepts);
            for (const word of words) api.stateCalls(p, "f", subject, 0, word);
        });
        for (const accepts of ["native", "no", null]) {
            assert.ok(row([], accepts).program);
            for (const words of [["during"], ["during", "foreign"]]) {
                assert.ok(row(words, accepts).program);
                const issue = row([...words, "overlapping"], accepts).issue;
                assert.deepEqual([issue?.code, issue?.field, issue?.item], ["IN10", "EXTERNAL02", "f"]);
            }
        }
    }
});

test("an omitted input type neither declares a name nor hides a library declaration", () => {
    const run = "export function run():void {}";
    const types = (rows, input = "int32") => invalid(run, project => {
        api.describeModule(project, "sys", "files", "Files", "1");
        for (const [name, type] of rows) api.declareItem(project, name, name, name, "export type " + name + " = " + type + ";");
        api.omitItem(project, "hidden", null, "hidden", 1, "unsupported result");
        api.omittedInput(project, "hidden", 0, input);
    });
    assert.equal(types([["Free", "int32"]], "Free"), null);
    assert.equal(types([["Omitted_0_0", "boolean"]]), null);
    assert.equal(types([["Omitted_0_0", "boolean"], ["Free", "Omitted_0_0"]], "Free"), null);
    assert.deepEqual(types([["Free", "Omitted_0_0"]]), ["IN10", "BIND02", "Free"]);
    assert.deepEqual(types([], "Omitted_0_0"), ["IN10", "BIND02", "hidden"]);
});

test("an owned argument containing a loan needs escapes only if the result depends on it", () => {
    const take = (type, escapes) => {
        const text = "class View { a: borrow<int32, x>; constructor(x: int32) { this.a = x; } } "
            + "export declare function take(v: " + type + "): void; export function run():void {}";
        return described(text, project => {
            api.nameItems(project, "app", "entry.ts", text);
            api.nameItem(project, "take", "take");
            api.stateThread(project, "take", "program", 0);
            api.stateRequires(project, "take", "whole", 0, "nothing", null);
            api.stateFact(project, "take", "whole", 0, "fails", "no");
            if (type === "owned<View>") api.stateFact(project, "take", "input", 0, "keeps", "no");
            if (escapes) api.stateFact(project, "take", "input", 0, "escapes", escapes);
        });
    };
    assert.ok(take("owned<View>").program);
    assert.ok(take("owned<View>", "no").program);
    assert.deepEqual(take("owned<View>", "result").diagnostics.map(d => d.code), ["EXTERNAL02"]);
    assert.deepEqual(take("View").diagnostics.map(d => d.code), ["EXTERNAL02"]);
    assert.ok(take("View", "no").program);
});

test("throw converts only the native error identified by a reader, with the ordinary ownership checks", () => {
    function native(body, evidence = true) {
        return described('import { Failure as Fault, last } from "io"; export function run(): void { ' + body + ' }', p => {
            api.mapModule(p, "app", "io", "sys", "io");
            api.describeModule(p, "sys", "io", "io", "1");
            api.declareType(p, "F", "Failure", "io::Error", "export declare class Failure");
            api.stateFact(p, "F", "whole", 0, "category", "owner");
            api.stateFact(p, "F", "whole", 0, "release", "platform");
            if (evidence) api.stateFact(p, "F", "whole", 0, "nativeError", "yes");
            api.declareItem(p, "L", "last", "last", "export declare function last(): Failure;");
            api.stateFact(p, "L", "whole", 0, "fails", "no");
            api.stateFact(p, "L", "whole", 0, "reenters", "no");
            api.stateThread(p, "L", "any", 0);
            api.stateRequires(p, "L", "whole", 0, "nothing", null);
        });
    }
    for (const body of ["throw last();", "const e: Fault = last(); throw move(e);",
        "try { throw last(); } catch (error) { throw move(error); }"]) {
        const result = native(body);
        assert.ok(result.program, JSON.stringify([body, result.issue, result.diagnostics]));
    }
    assert.deepEqual(native("throw last();", false).diagnostics.map(d => d.code), ["BODY02"]);
    assert.deepEqual(native("const e = last(); throw e;").diagnostics.map(d => d.code), ["BODY04"]);
    assert.deepEqual(native("const e: Error = last(); throw move(e);").diagnostics.map(d => d.code), ["BODY02"]);
});

function addressSource(p, file, id) {
    const source = 'import { Plain, ImplicitlyCopyable, ThreadBound } from "lang:capabilities"; '
        + 'export declare class Address<T extends Plain> implements ImplicitlyCopyable, ThreadBound {}';
    api.addModule(p, "app", file, Buffer.from(source));
    api.nameItems(p, "app", file, source);
    api.nameItem(p, "Address", id);
    api.stateFact(p, id, "whole", 0, "category", "handle");
    api.stateFact(p, id, "whole", 0, "identity", "yes");
    api.stateFact(p, id, "whole", 0, "runtime", "pointer.Pointer");
    api.stateFact(p, id, "type", 0, "storage", "absent");
    api.stateFact(p, id, "type", 0, "takes", "any");
}

test("the native reader and a source re-export use one Pointer identity in a Plain record", () => {
    const text = `
        import { Plain } from "lang:capabilities";
        import type { Public } from "./pass";
        import type { Packet } from "socket";
        function requirePlain<T extends Plain>(v: T): void {}
        export function get(packet: Packet): Public<uint8> | null {
            requirePlain(packet);
            return packet.link;
        }
    `;
    for (const link of ["Local<uint8>", "Local<uint8> | null"]) {
        const result = described(text, p => {
            addressSource(p, "supplier.ts", "source-address");
            api.addModule(p, "app", "pass.ts", Buffer.from('export { Address as Public } from "./supplier";'));
            api.mapModule(p, "app", "socket", "sys", "socket");
            api.describeModule(p, "sys", "socket", "socket", "1");
            api.referRole(p, "Local", "pointer.Pointer");
            api.declareType(p, "packet", "Packet", "packet", "export declare class Packet implements ImplicitlyCopyable, Plain");
            api.stateFact(p, "packet", "whole", 0, "category", "value");
            api.declareMember(p, "packet.link", "link", "link: " + link + ";");
            api.declareMember(p, "packet.pad", "pad", "pad: uint8[8];");
            api.declareMember(p, "packet.path", "path", "path: int8[108];");
        });
        assert.ok(result.program, JSON.stringify([link, result.issue, result.diagnostics]));
    }
});

test("source role imports reject missing, ambiguous and operation suppliers", () => {
    for (const [count, key] of [[0, "pointer.Pointer"], [2, "pointer.Pointer"], [1, "pointer.read"]]) {
        const issue = invalid("export function run(): void {}", p => {
            for (let i = 0; i < count; i++) addressSource(p, "address" + i + ".ts", "owner" + i);
            api.describeModule(p, "sys", "m", "m", "1");
            api.referRole(p, "Local", key);
        });
        assert.deepEqual(issue, ["IN10", "reference", key]);
    }
});

test("a raw native field cannot turn a managed handle, a string or a list into Plain storage", () => {
    for (const field of ["Handle", "Handle | null", "string", "uint8[]"]) {
        const result = described('import type { Packet } from "socket"; export function use(packet: Packet): void {}', p => {
            api.mapModule(p, "app", "socket", "sys", "socket");
            api.describeModule(p, "sys", "socket", "socket", "1");
            api.declareType(p, "handle", "Handle", "handle", "export declare class Handle implements ImplicitlyCopyable");
            api.stateFact(p, "handle", "whole", 0, "category", "handle");
            api.declareType(p, "packet", "Packet", "packet", "export declare class Packet implements ImplicitlyCopyable, Plain");
            api.stateFact(p, "packet", "whole", 0, "category", "value");
            api.declareMember(p, "packet.value", "value", "value: " + field + ";");
        });
        assert.equal(result.issue?.code, "IN10", JSON.stringify([field, result.issue, result.diagnostics]));
        assert.ok(["EXTERNAL02", "CAP03"].includes(result.issue.field), JSON.stringify(result.issue));
    }
    const source = 'import { Plain, ImplicitlyCopyable } from "lang:capabilities"; ' + "export declare class Fake implements ImplicitlyCopyable, Plain { pad: uint8[8]; }";
    const result = described(source, p => {
        api.nameItems(p, "app", "entry.ts", source);
        api.nameItem(p, "Fake", "f");
        api.stateFact(p, "f", "whole", 0, "category", "value");
    });
    assert.deepEqual(result.diagnostics.map(d => d.code), ["EXTERNAL02"]);
});

test("source rules cannot claim a native error identity", () => {
    const source = 'import { Plain, ImplicitlyCopyable } from "lang:capabilities"; ' + "export declare class Failure implements ImplicitlyCopyable {}";
    const result = described(source, p => {
        api.nameItems(p, "app", "entry.ts", source);
        api.nameItem(p, "Failure", "f");
        api.stateFact(p, "f", "whole", 0, "category", "handle");
        api.stateFact(p, "f", "whole", 0, "nativeError", "yes");
    });
    assert.deepEqual(result.diagnostics.map(d => d.code), ["EXTERNAL02"]);
});
