import { addSchema, schemaBytes } from "./graph-schema.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function start(text, limits = {}) {
    const project = api.createProject(false);
    api.limitSource(project, 100, limits.bytes ?? 100000, limits.nodes ?? 100000, 100);
    api.limitAnalysis(project, 128, limits.work ?? 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    add(project, "main.ts", text);
    api.addRoot(project, "app", "main.ts");
    return project;
}

function add(project, path, text, instance = "app") {
    api.addModule(project, instance, path, Buffer.from(text));
}

// Keep the byte budgets and offsets specific to the source under test.
function checkCode(text, bytes) {
    const project = start(text, { bytes: bytes + schemaBytes });
    addSchema(api, project);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 64);
    api.useAmbient(project, "app", "lang:defaults", "tsonic.json", 16, 31);
    api.useAmbient(project, "app", "lang:comptime", "tsonic.json", 32, 47);
    api.useAmbient(project, "app", "foreign", "tsonic.json", 48, 56);
    return api.checkSource(project);
}

test("code pays for UTF-8 from the remaining source bytes", () => {
    const text = 'export function run(): int32 { return code<() => int32>({ text: "() => 1 /*λ😀*/", types: [] })(); }';
    const check = bytes => checkCode(text, bytes);
    assert.deepEqual(api.checkSource(start(text, { bytes: 102 })).limit, {
        kind: "budget",
        dimension: "bytes",
        used: 0,
        requested: 103n,
        ceiling: 102,
        operation: "decode",
        trail: [{ instance: "app", module: "main.ts", start: null, end: null, text: null }],
    });
    const place = text.indexOf("code");
    for (const ceiling of [103, 120]) {
        assert.deepEqual(check(ceiling).limit, {
            kind: "budget",
            dimension: "bytes",
            used: schemaBytes + 103,
            requested: 18n,
            ceiling: schemaBytes + ceiling,
            operation: "function",
            trail: [{ instance: "app", module: "main.ts", start: place, end: place + 4, text: null }],
        });
    }
    assert.ok(check(121).assembly?.program);
});

test("two code sites pay for their texts in source order", () => {
    const call = 'code<() => int32>({ text: "() => 1", types: [] })()';
    const text = "export function run(): int32 { return " + call + " + " + call + "; }";
    const check = extra => checkCode(text, text.length + extra);
    const place = text.lastIndexOf("code");
    assert.deepEqual(check(13).limit, {
        kind: "budget",
        dimension: "bytes",
        used: schemaBytes + text.length + 7,
        requested: 7n,
        ceiling: schemaBytes + text.length + 13,
        operation: "function",
        trail: [{ instance: "app", module: "main.ts", start: place, end: place + 4, text: null }],
    });
    assert.ok(check(14).assembly?.program);
});

test("an array size or a class constant does not move an earlier code site to a later round", () => {
    const first = 'code<() => int32>({ text: "() => 1", types: [] })()';
    const last = 'code<() => int32>({ text: "() => 222", types: [] })()';
    for (const [definition, call] of [
        [
            "function f<N extends comptime<uint32>>(): int32 { const items = new int32[N * 2](); return " +
                first +
                " + items[0]; }",
            "f<2>()",
        ],
        [
            "class F<N extends comptime<uint32>> { static readonly n: uint32 = N * 2; f(): int32 { return " +
                first +
                " + int32(F.n); } }",
            "new F<2>().f()",
        ],
        [
            "function twice(n: uint32):uint32 {return n * 2;} function f<N extends comptime<uint32>>(): int32 { const items = new int32[twice(N)](); return " +
                first +
                " + items[0]; }",
            "f<2>()",
        ],
    ]) {
        const text = definition + " export function run(): int32 { return " + call + " + " + last + "; }";
        const check = extra => checkCode(text, text.length + extra);
        for (const [extra, requested, place] of [
            [0, 7n, text.indexOf("code")],
            [7, 9n, text.lastIndexOf("code")],
        ]) {
            assert.deepEqual(check(extra).limit, {
                kind: "budget",
                dimension: "bytes",
                used: schemaBytes + text.length + extra,
                requested,
                ceiling: schemaBytes + text.length + extra,
                operation: "function",
                trail: [{ instance: "app", module: "main.ts", start: place, end: place + 4, text: null }],
            });
        }
        assert.ok(check(16).assembly?.program);
    }
});

// The rows as "package path-or-name: names".
function open(project) {
    const { state, rows } = api.wantedModules(project);
    assert.equal(state, "open");
    return rows.map(row => `${row.instance} ${row.path ?? row.specifier}: ${row.names.join(" ")}`);
}

const stateOf = project => {
    const { state, rows } = api.wantedModules(project);
    assert.equal(rows.length, 0);
    return state;
};
const codes = result => result.diagnostics.map(row => [row.code, row.site.module, row.spelling, row.reason]);
test("slash settings have one pair of valid spans per package before discovery", () => {
    const span = api.settingsSpan;
    const set = (p, module = "pkg:pattern", name = "literal", m = span(1, 12), n = span(17, 24)) =>
        api.useSlash(p, "app", module, name, "tsonic.json", m, n);
    for (const args of [
        [""],
        [undefined, ""],
        [undefined, undefined, span(3, 2)],
        [undefined, undefined, undefined, span(-1, 4)],
    ]) {
        const p = start("export const x = 1;");
        set(p, ...args);
        assert.deepEqual(refusedInput(p), ["IN03", "slash", null]);
    }
    const repeated = start("export const x = 1;");
    set(repeated);
    set(repeated);
    assert.deepEqual(refusedInput(repeated), ["IN03", "slash", null]);
    const late = start("export const x = 1;");
    api.wantedModules(late);
    set(late);
    assert.deepEqual(refusedInput(late), ["IN10", "slash", null]);
});

const refusedInput = project => {
    const { issue } = api.checkSource(project);
    return issue && [issue.code, issue.field, issue.module];
};

test("the project is asked until nothing is missing, and each file is asked for once", () => {
    const project = start(`import { read as load } from "./files/read.js";
import * as disk from "x:disk";
import { write } from "./files/write";
export function main(): void { load(); write(); disk.sync(); disk.sync(); const free: disk.Space = disk.space(); }`);
    assert.deepEqual(open(project), [
        "app files/read.ts: read",
        "app x:disk: Space space sync",
        "app files/write.ts: write",
    ]);
    assert.deepEqual(open(project).length, 3, "a question without an answer stays");
    add(project, "files/write.ts", 'export { put as write } from "x:disk";');
    add(
        project,
        "files/read.ts",
        'import { put } from "x:disk"; import { all } from "../files/write.ts"; export function read(): void { put(); }',
    );
    assert.deepEqual(open(project), ["app x:disk: Space put space sync"]);
    const [row] = api.wantedModules(project).rows;
    assert.deepEqual(
        [row.module, row.specifier, row.path],
        ["files/read.ts", "x:disk", null],
        "the first place in the order of the modules",
    );
    add(
        project,
        "disk.ts",
        "export class Space {}\nexport function space(): Space { return new Space(); }\nexport function sync(): void {}\nexport function put(): void {}",
        "disk@1",
    );
    api.mapModule(project, "app", "x:disk", "disk@1", "disk.ts");
    assert.equal(stateOf(project), "complete");
    assert.deepEqual(codes(api.checkSource(project)), [["LINK03", "files/read.ts", "all", null]]);
});

test("the physical importer is independent of its key, logical module and diagnostic path", () => {
    const project = start('import { read } from "./text/read"; export function main(): void { read(); }');
    add(project, "entry", 'import { a } from "../../text/shared"; export function read(): void { a(); }');
    api.nameModule(project, "text/read.ts", "x/text/read.ts", "installed/acme/src/x/text/read.ts");
    assert.deepEqual(open(project), ["app text/shared.ts: a"]);
    add(project, "text/shared.ts", "export function a(): void {}");
    assert.equal(stateOf(project), "complete");
    assert.deepEqual(codes(api.checkSource(project)), []);
});

test("a project that was collected in steps is the project that was given at once", () => {
    const files = [
        ["a.ts", 'import { b } from "./b"; export function a(): int32 { return b(); }'],
        ["b.ts", "export function b(): int32 { return 1; }"],
    ];
    const main = 'import { a } from "./a"; export function main(): int32 { return a(); }';
    const outcome = (ask, limits, order) => {
        const project = start(main, limits);
        for (const position of order) {
            if (ask) {
                api.wantedModules(project);
            }
            add(project, ...files[position]);
        }
        const { assembly, limit, issue, diagnostics } = api.checkSource(project);
        const program = assembly?.program ?? null;
        assert.deepEqual([issue, diagnostics], [null, []]);
        return program === null
            ? [limit.dimension, limit.ceiling]
            : [api.programModules(program), api.programEntries(program)];
    };
    const whole = outcome(false, {}, [0, 1]);
    assert.deepEqual(
        whole[0].map(row => row.module),
        ["a.ts", "b.ts", "main.ts"],
    );
    for (const dimension of ["nodes", "work"]) {
        let least = 0;
        for (let step = 4096; step >= 1; step /= 2) {
            if (outcome(false, { [dimension]: least + step }, [0, 1])[0] === dimension) {
                least += step;
            }
        }
        for (const ask of [true, false]) {
            for (const order of [
                [0, 1],
                [1, 0],
            ]) {
                assert.deepEqual(
                    outcome(ask, { [dimension]: least }, order),
                    [dimension, least],
                    "one less than enough",
                );
                assert.deepEqual(outcome(ask, { [dimension]: least + 1 }, order), whole, "exactly enough");
            }
        }
    }
});

test("the compiler answers reserved names before asking for libraries", () => {
    const reason = "Names that begin with tsonic belong to no library.";
    const source = name => `import { z } from "${name}"; export function a(): int32 { return z(); }`;
    const map = (project, name) => {
        add(project, "z.ts", "export function z(): int32 { return 1; }", "lib");
        api.mapModule(project, "app", name, "lib", "z.ts");
    };
    for (const name of ["tsonic", "tsonic/forbidden", "tsonic:bad"]) {
        assert.equal(api.reservedLibraryReason(name), reason);
        const one = start(source(name));
        assert.equal(stateOf(one), "complete");
        assert.deepEqual(codes(api.checkSource(one)), [["LINK07", "main.ts", name, reason]]);
        for (const early of [false, true]) {
            const project = start(source(name));
            if (!early) {
                assert.equal(stateOf(project), "complete");
            }
            map(project, name);
            assert.deepEqual(refusedInput(project), ["IN10", "answer", "z.ts"]);
        }
    }
    for (const name of ["tsonicx", "x/tsonic"]) {
        assert.equal(api.reservedLibraryReason(name), null);
        const project = start(source(name));
        assert.deepEqual(open(project), ["app " + name + ": z"]);
        map(project, name);
        assert.ok(api.checkSource(project).assembly?.program);
    }
    const both = start('import { unused } from "tsonic"; ' + source("other"));
    assert.deepEqual(open(both), ["app other: z"]);
    map(both, "other");
    assert.deepEqual(codes(api.checkSource(both)), [["LINK07", "main.ts", "tsonic", reason]]);
    const ambient = start("export function a(): void {}");
    api.beginAutoImports(ambient, "app", "tsonic.json", 0, 15);
    api.useAmbient(ambient, "app", "tsonic", "tsonic.json", 8, 14);
    assert.equal(stateOf(ambient), "complete");
    assert.deepEqual(codes(api.checkSource(ambient)), [["LINK07", "tsonic.json", "tsonic", reason]]);
    const local = start(source("./tsonic"));
    add(local, "tsonic.ts", "export function z(): int32 { return 1; }");
    assert.ok(api.checkSource(local).assembly?.program);
});

test("a refused library has the reason of the caller, and a question without an answer has none", () => {
    const text =
        'import { a } from "x:one"; import { b } from "x:two"; import { c } from "./three"; import { d } from "./four";\nexport function main(): void {}';
    const project = start(text);
    api.wantedModules(project);
    api.answerUnknown(project, "app", "x:one", "no library has it");
    api.answerMissing(project, "app", "three.ts");
    assert.deepEqual(open(project), ["app x:two: b", "app four.ts: d"]);
    const result = api.checkSource(project);
    assert.deepEqual(codes(result), [
        ["LINK07", "main.ts", "x:one", "no library has it"],
        ["LINK07", "main.ts", "x:two", null],
        ["LINK01", "main.ts", "./three", null],
        ["LINK01", "main.ts", "./four", null],
    ]);
    const complete = start(text);
    for (const name of ["x:one", "x:two"]) {
        api.answerUnknown(complete, "app", name, "none");
    }
    for (const path of ["three.ts", "four.ts"]) {
        api.answerMissing(complete, "app", path);
    }
    assert.equal(stateOf(complete), "complete", "everything is answered; the check reports the answers");
    assert.equal(api.checkSource(complete).diagnostics.length, 4);
});

test("a name with several owners is told so by the caller, and no module is needed for it", () => {
    const project = start('import { a } from "x:one"; import { b } from "x:two"; export function main(): void {}');
    api.wantedModules(project);
    api.answerSeveral(project, "app", "x:one", "one and two have it");
    api.answerUnknown(project, "app", "x:two", "none");
    assert.equal(stateOf(project), "complete");
    assert.deepEqual(codes(api.checkSource(project)), [
        ["LINK02", "main.ts", "x:one", "one and two have it"],
        ["LINK07", "main.ts", "x:two", "none"],
    ]);
});

test("a finding in a source stops the questions, and the open ones are not findings", () => {
    const project = start('import { a } from "./a"; import { b } from "x:b"; export function main( {');
    assert.equal(stateOf(project), "stopped");
    const result = api.checkSource(project);
    assert.ok(result.diagnostics.length > 0);
    assert.deepEqual(
        result.diagnostics.filter(row => row.code.startsWith("LINK")),
        [],
    );
    const answered = start('import { a } from "./a"; export function main( {');
    api.answerMissing(answered, "app", "a.ts");
    assert.ok(api.checkSource(answered).diagnostics.some(row => row.code === "LINK01"));
    assert.equal(stateOf(start("", { nodes: 0 })), "stopped");
    assert.equal(stateOf(api.createProject(false)), "stopped");
});

test("an answer is final, and what the first question fixed cannot change", () => {
    const text = 'import { a } from "./a"; import { b } from "x:b"; export function main(): void {}';
    const later = change => {
        const project = start(text);
        api.wantedModules(project);
        change(project);
        return refusedInput(project);
    };
    const twice = (first, second) =>
        later(project => {
            first(project);
            api.wantedModules(project);
            second(project);
        });
    const missing = project => api.answerMissing(project, "app", "a.ts"),
        unknown = project => api.answerUnknown(project, "app", "x:b", "none");
    const found = project => add(project, "a.ts", "export function a(): void {}");
    const other = project => {
        api.addModule(project, "app", "again", Buffer.from(""));
        api.nameModule(project, "a.ts", "a.ts", "a.ts");
    };
    const mapped = project => api.mapModule(project, "app", "x:b", "app", "main.ts");
    const late = ["IN10", "answer", null];
    for (const [first, second] of [
        [missing, missing],
        [unknown, unknown],
        [found, missing],
        [mapped, unknown],
    ]) {
        assert.deepEqual(twice(first, second), late);
    }
    assert.deepEqual(twice(missing, found), ["IN10", "answer", "a.ts"]);
    assert.deepEqual(twice(found, other), ["IN10", "answer", "again"]);
    assert.deepEqual(twice(unknown, mapped), ["IN10", "answer", "main.ts"]);
    assert.deepEqual(
        later(project => api.addRoot(project, "app", "main.ts")),
        ["IN10", "root", null],
    );
    assert.deepEqual(
        later(project => api.limitSource(project, 1, 1, 1, 1)),
        ["IN10", "limits", null],
    );
    assert.deepEqual(
        later(project => api.answerUnknown(project, "app", "x:b", "")),
        ["IN03", "answer", null],
    );
    assert.throws(() => later(project => api.nameModule(project, "b.ts", "b.ts", "b.ts")), /Nothing was added/);
    const project = start("export function main(): void {}");
    assert.ok(api.checkSource(project).assembly?.program);
    assert.deepEqual(refusedInput(project), ["IN10", "project", null]);
    assert.equal(stateOf(project), "stopped");
});

test("a resolved path covers every target of each importing file", () => {
    const outcome = (entry, facade, leaf) => {
        const project = start('import { b } from "./a"; export function main(): void { b(); }');
        add(project, "a.ts", 'export { b } from "./b";');
        add(project, "b.ts", "export function b(): void {}");
        for (const [path, targets] of [
            ["main.ts", entry],
            ["a.ts", facade],
            ["b.ts", leaf],
        ]) {
            for (const target of targets) {
                api.useTarget(project, "app", path, target);
                api.offerTarget(project, "app", path, false, target);
            }
        }
        return codes(api.checkSource(project));
    };
    assert.deepEqual(outcome("x", "yx", "xyz"), []);
    assert.deepEqual(outcome("x", "xy", "xz"), [["LINK09", "a.ts", "./b", "x, z"]]);
    assert.deepEqual(outcome("yz", "xy", "xy"), [["LINK09", "main.ts", "./a", "x, y"]]);
    assert.deepEqual(outcome("x", "x", "x"), []);
});

test("the unavailable answer carries the selected dependency chain", () => {
    const project = start('import { b } from "widgets"; export function main(): void { b(); }');
    api.offerTarget(project, "app", "widgets", true, "rust");
    api.answerUnavailable(project, "app", "widgets", true, "rust. widgets needs display.");
    assert.deepEqual(codes(api.checkSource(project)), [
        ["LINK09", "main.ts", "widgets", "rust. widgets needs display."],
    ]);
});

test("invalid and duplicate target rows are input errors", () => {
    for (const put of [
        p => api.useTarget(p, "app", "absent.ts", "x"),
        p => api.useTarget(p, "app", "main.ts", ""),
        p => api.useTarget(p, "app", "main.ts", "x"),
        p => api.offerTarget(p, "app", "a.ts", false, "x"),
        p => api.offerTarget(p, "app", "a.ts", 1, "x"),
    ]) {
        const project = start("export function main(): void {}");
        api.useTarget(project, "app", "main.ts", "x");
        api.offerTarget(project, "app", "a.ts", false, "x");
        put(project);
        assert.equal(api.checkSource(project).issue?.field, "target");
    }
});

test("the members that a program spells are known once and in order", () => {
    const project = start(`import * as x from "x:x"; class P { readonly size: int32; constructor() { this.size = 1; } }
export function main(): int32 { const p = new P(); const y: x.Kind = x.make().next; return p.size + p.size; }`);
    api.wantedModules(project);
    assert.deepEqual(api.spelledMembers(project), ["make", "next", "size"]);
});

test("a bound class asks for uncalled members before the reader builds its description", () => {
    const project = start(`import { Group as NativeGroup } from "./scope.rs";
        import { attr, native } from "lang:attributes";
        class Local { ignore(): void {} }
        interface Other { unrelated(): void; }
        attr(native({ binds: NativeGroup, category: "owner", release: "platform" }), {
            constructor: native({ thread: "any", requires: "nothing" }),
            spawn: native({ thread: "any", requires: "nothing", receiver: { escapes: "no" } }),
            create: native({ thread: "any", requires: "nothing" })
        });
        export declare class Group {
            constructor();
            spawn(): void;
            static create(): void;
        }`);
    api.nativeEnding(project, ".rs");
    api.wantedModules(project);
    const members = api.spelledMembers(project);
    assert.deepEqual(members, ["constructor", "create", "spawn"]);
    api.mapModule(project, "app", "./scope.rs", "host", "scope");
    api.describeModule(project, "host", "scope", "scope.rs", "1");
    api.declareBinding(project, "group", null, "Group", "class", 0);
    for (const name of members) {
        const kind = name === "constructor" ? "constructor" : name === "create" ? "static" : "method";
        api.declareBinding(project, name, "Group", name, kind, 0);
    }
    const result = api.checkSource(project);
    assert.ok(result.assembly?.program, JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
});

test("a name behind a local that hides the module is asked for, but is no finding", () => {
    const project = start(`import * as x from "x:x"; class P { readonly size: int32; constructor() { this.size = 1; } }
export function main(): int32 { x.go(); return inner(new P()); }
function inner(x: P): int32 { return x.size; }`);
    assert.deepEqual(open(project), ["app x:x: go size"]);
    add(project, "x.ts", "export function go(): void {}", "x");
    api.mapModule(project, "app", "x:x", "x", "x.ts");
    assert.deepEqual(codes(api.checkSource(project)), []);
});

test("a common form asks for the names in its header even when an unused name shares the import", () => {
    const project = start('import { read } from "./p"; export function main(): int32 { return read(1); }');
    add(project, "p.t.ts", "export function read(n: int32): int32 { return n; }");
    api.nameModule(project, "p.ts", "p.t.ts", "p.t.ts");
    api.addForm(
        project,
        "app",
        "p.ts",
        Buffer.from('import { Size, unused } from "types"; export function read(n: Size): int32 { return unused(n); }'),
    );
    api.nameModule(project, "p.ts", "p.ts", "p.ts");
    assert.deepEqual(open(project), ["app types: Size"]);
    add(project, "types.ts", "export type Size = int32;", "types");
    api.mapModule(project, "app", "types", "types", "types.ts");
    assert.equal(stateOf(project), "complete");
    assert.deepEqual(codes(api.checkSource(project)), []);
});

test("the first native description closes file mappings, even in a single batch", () => {
    for (const late of [true, false]) {
        const p = start('import {x} from "misc"; export function f():void { x(); }');
        add(p, "misc", "export function x():void {}", "lib");
        const map = () => api.mapModule(p, "app", "misc", "lib", "misc");
        if (!late) {
            map();
        }
        api.describeModule(p, "lib", "math", "math", "v");
        api.describeModule(p, "lib", "other", "other", "v");
        if (late) {
            map();
        }
        if (late) {
            assert.deepEqual(refusedInput(p), ["IN10", "mapping", "misc"]);
        } else {
            assert.ok(api.checkSource(p).assembly?.program);
        }
    }
});

test("descriptions require resolved source paths and may themselves be mapped later", () => {
    const describe = p => api.describeModule(p, "lib", "math", "math", "v");
    const local = () => start('import {x} from "./misc"; export function f():void { x(); }');
    const pending = local();
    describe(pending);
    assert.deepEqual(refusedInput(pending), ["IN10", "path", null]);
    const early = local();
    add(early, "misc.ts", "export function x():void {}");
    describe(early);
    assert.ok(api.checkSource(early).assembly?.program);
    const missing = local();
    api.answerMissing(missing, "app", "misc.ts");
    describe(missing);
    assert.deepEqual(
        api.checkSource(missing).diagnostics.map(d => d.code),
        ["LINK01"],
    );
    const late = local();
    describe(late);
    api.answerMissing(late, "app", "misc.ts");
    assert.deepEqual(refusedInput(late), ["IN10", "path", null]);
    const target = start('import {N} from "math"; export function f():int32 { return N; }');
    describe(target);
    api.declareItem(target, "N", "N", "N", "export const N:int32 = 1;");
    api.mapModule(target, "app", "math", "lib", "math");
    assert.ok(api.checkSource(target).assembly?.program);
});

function withSystem(body, declaration = "export declare function linux(): boolean;", fails = false) {
    const project = start('import { linux as os } from "./system";\n' + body);
    add(
        project,
        "system.ts",
        `import { attr, native } from "lang:attributes";
        attr(native({ runtime: "target.linux", fails: ${fails}, reenters: false, thread: "any", requires: "nothing" }));
        ${declaration}`,
    );
    return project;
}

test("native imports have a single canonical address per installation and exact extension", () => {
    const project = start(`import { a } from "./native/items.cs";
        import { b } from "./x/../native/items.cs";
        import { c } from "./reader";
        export function sum(): int32 { return a + b + c; }`);
    add(project, "reader.ts", 'export { b as c } from "../native/items.cs";');
    api.nameModule(project, "reader.ts", "x/reader.cs.ts", "src/x/reader.cs.ts");
    api.nativeEnding(project, ".cs");
    assert.deepEqual(open(project), ["app ./native/items.cs: a b"]);
    api.describeModule(project, "imported", "items", "native/items.cs", "1");
    for (const name of ["a", "b"]) {
        api.declareItem(project, name, name, name, `export const ${name}: int32 = 3;`);
    }
    api.mapModule(project, "app", "./native/items.cs", "imported", "items");
    const result = api.checkSource(project);
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, codes(result)]));
    const missing = start('import { f } from "./sub/file.rs";');
    api.nativeEnding(missing, ".rs");
    assert.deepEqual(open(missing), ["app ./sub/file.rs: f"]);
    api.answerUnknown(missing, "app", "./sub/file.rs", "missing file");
    assert.deepEqual(codes(api.checkSource(missing)), [["LINK07", "main.ts", "./sub/file.rs", "missing file"]]);
});

test("only active native file imports reach the reader on a fixed system", () => {
    const body = `import { run } from "./dir/task.rs";
        import { other } from "./dir/unused.rs";
        export function check(): void { if (!os()) run(); }`;
    for (const linux of [false, true]) {
        const project = withSystem(body);
        api.nativeEnding(project, ".rs");
        assert.deepEqual(open(project), ["app ./dir/task.rs: run", "app ./dir/unused.rs: other"]);
        const selected = api.activeModules(project, linux);
        assert.deepEqual(
            selected.rows.map(x => x.specifier),
            linux ? ["./dir/unused.rs"] : ["./dir/task.rs", "./dir/unused.rs"],
        );
        if (linux) {
            api.answerUnknown(project, "app", "./dir/unused.rs", "missing file");
            assert.deepEqual(codes(api.checkSource(project)), [
                ["LINK07", "main.ts", "./dir/unused.rs", "missing file"],
            ]);
        }
    }
});

test("a native suffix is a single valid extension fixed before collection", () => {
    for (const suffix of ["", ".", "cs", ".ts", "../rs", ".a.b", ".x/y", ".x\\y"]) {
        const project = start("export function run(): void {}");
        api.nativeEnding(project, suffix);
        assert.equal(api.checkSource(project).issue?.code, "IN03", suffix);
    }
    const fixed = start('import { a } from "./x.cs";');
    assert.deepEqual(open(fixed), ["app x.cs.ts: a"]);
    api.nativeEnding(fixed, ".cs");
    assert.equal(api.checkSource(fixed).issue?.code, "IN10");
});

test("system selection only requests the active imports and their members", () => {
    const body = `import { darwin, unix, unused } from "x:c";
export function read(thread: boolean): void {
    if (thread && !os()) darwin().task();
    if (os() && thread) unix().thread();
    if (os()) return;
    darwin().info();
}`;
    for (const linux of [true, false]) {
        const project = withSystem(body);
        assert.deepEqual(open(project), ["app x:c: darwin unix unused"]);
        const active = api.activeModules(project, linux);
        assert.deepEqual(
            active.rows.map(x => x.names),
            [linux ? ["unix", "unused"] : ["darwin", "unused"]],
        );
        assert.deepEqual(api.spelledMembers(project), linux ? ["thread"] : ["info", "task"]);
    }
});

test("the system can exclude a whole native request and the rest of a block after a selected exit", () => {
    for (const code of [
        "if (!os()) absent();",
        "if (os()) return; absent();",
        'if (os()) throw new Error("Darwin only"); absent();',
        "if (thread && !os()) absent();",
        "if (!os() && absent()) return;",
        "if (os()) {} else absent();",
    ]) {
        const project = withSystem(
            'import { absent } from "x:c"; export function check(thread: boolean): void { ' + code + " }",
        );
        assert.equal(open(project).length, 1);
        assert.equal(api.activeModules(project, true).state, "complete", code);
        const checked = api.checkSource(project);
        assert.ok(checked.assembly?.program, code + JSON.stringify([checked.issue, codes(checked)]));
    }
});

test("system selection sees a parameter only inside its own function", () => {
    const project = withSystem(`import { absent } from "x:c";
export function first(os: () => boolean): boolean { return os(); }
export function second(): void { if (!os()) absent(); }`);
    open(project);
    assert.equal(api.activeModules(project, true).state, "complete");
    const checked = api.checkSource(project);
    assert.ok(checked.assembly?.program, JSON.stringify([checked.issue, codes(checked)]));
});

test("native type uses follow the chosen arm, including a renamed type-only import", () => {
    const body = `import type { kevent as Event } from "libc";
        export function run(): void { if (!os()) { const event: Event | null = null; } }`;
    for (const linux of [false, true]) {
        const project = withSystem(body);
        assert.deepEqual(open(project), ["app libc: kevent"]);
        const active = api.activeModules(project, linux);
        assert.deepEqual(
            active.rows.map(row => row.names),
            linux ? [] : [["kevent"]],
        );
        if (linux) {
            const result = api.checkSource(project);
            assert.ok(result.assembly?.program, JSON.stringify([result.issue, codes(result)]));
        }
    }
    const signature = withSystem(body + "export function keep(e: Event): void {}");
    open(signature);
    assert.deepEqual(
        api.activeModules(signature, true).rows.map(row => row.names),
        [["kevent"]],
    );
});

test("system selection respects nested and sibling scopes and the whole declaration region", () => {
    for (const inner of [
        "{ const os = f; if (!os()) dynamic(); }",
        "{ if (!os()) dynamic(); const os = f; }",
        "{ const { os } = item; if (!os()) dynamic(); }",
        "{ const os = f; { const os = g; } if (!os()) dynamic(); }",
        "const run = (os: () => boolean): void => { if (!os()) dynamic(); };",
        "for (const os of items) { if (!os()) dynamic(); }",
    ]) {
        const project = withSystem(`import { before, dynamic, after } from "x:c";
export function check(): void {
    if (!os()) before();
    ${inner}
    if (!os()) after();
}`);
        open(project);
        assert.deepEqual(
            api.activeModules(project, true).rows.map(row => row.names),
            [["dynamic"]],
            inner,
        );
    }
});

const sourceQuery = `import { attr as a, native as n } from "lang:attributes";
a(n({ runtime: "target.linux", thread: "any", fails: false, reenters: false, requires: "nothing" }));
export declare function onLinux(): boolean;`;

test("a source directive identifies the system through re-exports and namespaces before any native answer", () => {
    for (const [imports, query] of [
        ['import { onLinux as os } from "./system";', "os"],
        ['import { check as os } from "./facade";', "os"],
        ['import * as system from "./facade";', "system.check"],
        ['import { onLinux as os } from "./star";', "os"],
    ]) {
        for (const linux of [true, false]) {
            const project = start(`${imports}
import { darwin, unix } from "x:c";
export function read(): void { if (${query}()) unix(); else darwin(); }`);
            add(project, "system.ts", sourceQuery);
            add(project, "facade.ts", 'export { onLinux as check } from "./system";');
            add(project, "star.ts", 'export * from "./system";');
            assert.deepEqual(open(project), ["app x:c: darwin unix"]);
            assert.deepEqual(
                api.activeModules(project, linux).rows.map(x => x.names),
                [linux ? ["unix"] : ["darwin"]],
                imports,
            );
        }
    }
});

test("final binding consumes the admitted source contract and ignores the missing file on the other system", () => {
    const project = start(`import { onLinux } from "./system";
import { absent } from "x:c";
export function read(): void { if (!onLinux()) absent(); }`);
    add(project, "system.ts", sourceQuery);
    assert.deepEqual(open(project), ["app x:c: absent"]);
    assert.equal(api.activeModules(project, true).state, "complete");
    const result = api.checkSource(project);
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, codes(result)]));
});

test("ordinary functions, incorrect contracts and different marker bindings keep both paths", () => {
    for (const system of [
        "export function onLinux(): boolean { return true; }",
        sourceQuery.replace("fails: false", "fails: true"),
        sourceQuery.replace("boolean", "int32"),
        sourceQuery.replace("lang:attributes", "./ordinary"),
    ]) {
        const project = start(`import { onLinux } from "./system";
import { darwin, unix } from "x:c";
export function read(): void { if (onLinux()) unix(); else darwin(); }`);
        add(project, "system.ts", system);
        add(project, "ordinary.ts", "export function attr():void {} export function native():void {}");
        open(project);
        assert.deepEqual(
            api.activeModules(project, true).rows.map(x => x.names),
            [["darwin", "unix"]],
            system,
        );
    }
});

test("an explicit ordinary export hides the system declaration behind a star", () => {
    const project = start(`import { onLinux } from "./facade";
import { darwin, unix } from "x:c";
export function read(): void { if (onLinux()) unix(); else darwin(); }`);
    add(project, "system.ts", sourceQuery);
    add(project, "facade.ts", 'export * from "./system"; export function onLinux(): boolean { return false; }');
    open(project);
    assert.deepEqual(
        api.activeModules(project, true).rows.map(x => x.names),
        [["darwin", "unix"]],
    );
});

test("a conflicting source contract cannot prune a branch", () => {
    const project = withSystem(
        'import { call } from "x:c"; export function f(): void { if (!os()) call(); }',
        undefined,
        true,
    );
    open(project);
    assert.deepEqual(
        api.activeModules(project, true).rows.map(x => x.names),
        [["call"]],
    );
});

test("a native namespace asks only for the live member", () => {
    for (const linux of [true, false]) {
        const project = withSystem(
            'import * as io from "x:c"; export function f(): void { if (os()) io.unix(); else io.darwin(); }',
        );
        open(project);
        assert.deepEqual(
            api.activeModules(project, linux).rows.map(x => x.names),
            [linux ? ["unix"] : ["darwin"]],
        );
    }
});

test("a competing import prevents system selection even before its native answer", () => {
    const project = withSystem(`import { probe as os, execute } from "x:c";
export function check(): void { if (!os()) execute(); }`);
    open(project);
    assert.deepEqual(api.activeModules(project, true).rows[0].names, ["execute", "probe"]);
});

test("system selection preserves explicit exports, shadowing and runtime tests", () => {
    const project = withSystem(`import { execute } from "x:c";
export { always } from "x:c";
export function f(os: () => boolean): void { if (!os()) execute(); }`);
    open(project);
    assert.deepEqual(api.activeModules(project, true).rows[0].names, ["always", "execute"]);
    const invalid = withSystem(
        'import { call } from "x:c"; export function f(): void { if (!os()) call(); }',
        "export declare function linux(): int32;",
    );
    open(invalid);
    assert.deepEqual(api.activeModules(invalid, true).rows[0].names, ["call"]);
});

test("later slash settings still require a new owner, valid spans and one setting per installation", () => {
    const begin = () => {
        const p = start('import { word } from "words:first"; export function run(): string { return word(); }');
        api.wantedModules(p);
        return p;
    };
    const set = (p, start = 1) =>
        api.useSlash(
            p,
            "words",
            "./grammar",
            "parse",
            "tsonic.json",
            api.settingsSpan(start, 10),
            api.settingsSpan(20, 25),
        );
    const absent = begin();
    set(absent);
    assert.deepEqual(refusedInput(absent), ["IN03", "slash", null]);
    for (const reason of ["duplicate", "malformed", "late", "amended"]) {
        const p = begin();
        add(p, "first.ts", 'export function word(): string { return ""; }', "words");
        api.mapModule(p, "app", "words:first", "words", "first.ts");
        if (reason === "duplicate" || reason === "amended") {
            set(p);
        }
        const late = reason === "late" || reason === "amended";
        if (late) {
            api.wantedModules(p);
        }
        set(p, reason === "malformed" ? 11 : 1);
        assert.deepEqual(refusedInput(p), [late ? "IN10" : "IN03", "slash", null], reason);
    }
});
