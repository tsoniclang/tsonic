import { addSchema, graphFiles, graphImports } from "../project/graph-schema.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });
});

function check(source, depth = 128, definitions = null) {
    const project = api.createProject(false);
    addSchema(api, project);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, depth, 100000000, 1000);
    api.limitEvaluation(project, 100000, 128, 1000000);
    if (definitions !== null) {
        api.addModule(project, "app", "types.ts", Buffer.from(definitions + graphImports));
    }
    api.addModule(
        project,
        "app",
        "entry.ts",
        Buffer.from(source + graphImports + 'import { drop } from "lang:classes";'),
    );
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

// The functions of the program without its arrows, and its classes.
function contents(source) {
    const { assembly, diagnostics } = check(source);
    const program = assembly?.program ?? null;
    assert.ok(program, JSON.stringify([...diagnostics].map(row => [row.code, row.site.start, row.site.end])));
    const count = (total, name) =>
        Array.from({ length: total }, (_, i) => name(program, i))
            .filter(name => name !== null)
            .sort();
    return {
        functions: count(api.bodyCount(program), api.bodyText),
        classes: count(api.classCount(program), api.className),
        modules: [...api.programModules(program)].length,
    };
}

// Each text stands in a function of its own, with the function type before it.
function refused(declarations, rows) {
    const functions = rows.map(
        ([form, text], i) =>
            `export function f${i}(): void { const f = code<${form}>({ text: ${JSON.stringify(text)}, types: [] }); }`,
    );
    const { diagnostics, assembly } = check(declarations + functions.join("\n"));
    const program = assembly?.program ?? null;
    assert.equal(program, null);
    assert.deepEqual(
        [...diagnostics].map(row => [row.code, row.site.text.start, row.site.text.end]).sort(),
        rows
            .flatMap(([, text, ...found]) =>
                found.map(([code, at]) => [code, text.indexOf(at), text.indexOf(at) + at.length]),
            )
            .sort(),
    );
}

const own = "(x: int32) => int32";

test("each text of a round has its findings, also beside one that has no function", () => {
    refused(
        "class User { name: string; constructor() { this.name = 'u'; } } function next(x: int32): int32 { return x; } ",
        [
            [own, "x => comptime(3)", ["CODE04", "comptime"]],
            [own, "x => { const f = (y: int32) => y; return 1; }", ["CODE02", "(y: int32) => y"]],
            [own, "x => missing(x)", ["BIND04", "missing"]],
            ["(x: string) => int32", "(x: int32) => 1", ["CODE07", "int32"]],
            [own, "<int32>(x) => x", ["CODE05", "<int32>"]],
            [own, "x => next(x);", ["CODE02", ";"]],
            [own, "x => x << 40", ["NUM04", "40"]],
            ["(x: User) => string", "x => x.nope", ["FIELD04", "nope"]],
            [own, "(x, y) => 1", ["CODE07", "y"]],
            [own, "x => next(x)"],
        ],
    );
});

test("a width or a position in a text that the value of a constant makes wrong is a finding", () => {
    const size = value => `function size(): uint32 { return ${value}; } const k: uint32 = size(); `,
        list = "(x: int32[32]) => int32";
    for (const other of ["", "function unused(): uint32 { return k; } "]) {
        refused(size(32) + other, [
            [own, "x => x << k", ["NUM04", "k"]],
            [list, "x => x[k]", ["INDEX01", "k"]],
            [own, "x => 1"],
        ]);
        assert.ok(
            check(
                size(31) +
                    other +
                    `export function run(): void { const f = code<${own}>({ text: "x => x << k", types: [] }); const g = code<${list}>({ text: "x => x[k]", types: [] }); }`,
            ).assembly?.program,
        );
    }
});

test("a generic cleanup method cannot let out the error of a made function", () => {
    const box =
        text => `class Box<T> { constructor() {} @drop end(this: mut<Box<T>>): void { const g = code<${own}>({ text: "${text}", types: [] }); const n = g(1); } }
        export function run(): void { const x = new Box<int32>(); }`;
    assert.ok(check(box("x => 1")).assembly?.program);
    assert.deepEqual(
        [...check(box("x => { throw new Error('no'); }")).diagnostics].map(row => row.code),
        ["DROP03"],
    );
});

test("a class behind new in a text takes no type arguments", () => {
    refused("class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } } ", [
        ["(x: int32) => Box<int32>", "x => new Box<int32>(x)"],
        ["(x: int32) => Box<int32>", "x => new Bix(x)", ["BIND04", "Bix"]],
    ]);
});

test("the program has the made functions, and nothing that worked them out", () => {
    const printer = `type Text = { text: string, types: TypeReference[] };
        function rest(name: string): string { return "x." + name; }
        function printer(type: TypeAst): Text { if (!is<RecordType>(type)) throw new Error("no record"); return { text: "x => " + rest(type.fields[0].name), types: [] }; }
        function print<T>(value: T): string { return code<(x: T) => string>(printer(ast<T>()))(value); }
        type User = { name: string }; `;
    assert.deepEqual(
        contents(
            printer +
                "export function run(): string { return print<User>({ name: 'a' }) + print<{ title: string }>({ title: 'b' }) + print<User>({ name: 'c' }); }",
        ),
        {
            functions: ["code", "code", "print<{ name: string }>", "print<{ title: string }>", "run"],
            classes: [],
            modules: 1 + graphFiles.length,
        },
    );
    // Nobody calls `print`, so it has no text. A made function that nothing runs is checked and left out.
    assert.deepEqual(contents(printer + "export function run(): int32 { return 1; }").functions, ["run"]);
    assert.deepEqual(
        contents(
            printer +
                "function idle(): string { return print<User>({ name: 'a' }); } export function run(): int32 { return 1; }",
        ).functions,
        ["run"],
    );
});

test("a library that always needs a further text ends at the limit for the depth", () => {
    const grow = `function grow<T>(x: T[]): int32 { return code<(x: T[]) => int32>({ text: "x => { const l: T[][] = []; return grow<T[]>(l); }", types: [] })(x); }
        export function run(): int32 { return grow<int32>([1]); }`;
    const { limit, assembly } = check(grow, 24);
    const program = assembly?.program ?? null;
    assert.deepEqual([program, limit.dimension, limit.ceiling], [null, "depth", 24]);
    const source = row => grow.slice(row.start, row.end);
    const [site, ...requests] = limit.trail;
    assert.equal(source(site), "code");
    assert.equal(site.text, null);
    assert.equal(requests.length, 25);
    const first = requests.pop();
    assert.equal(source(first), "grow<int32>([1])");
    assert.equal(first.text, null);
    for (const request of requests) {
        assert.equal(source(request), "code");
        const { text, start, end } = request.text;
        assert.equal(text.slice(start, end), "grow<T[]>(l)");
    }
});

test("the program that a backend receives has no arrow of an ast parameter, neither of a template nor of an instance", () => {
    for (const source of [
        "function holds(test: ast<(x: int32) => boolean>): int32 { return 1; } export function run(): int32 { return holds(x => x > 18); }",
        "function holds<T>(test: ast<(x: T) => boolean>): int32 { return 1; } function via<T>(): int32 { return holds<T>(x => true); } export function run(): int32 { return via<int32>(); }",
    ]) {
        assert.equal(api.quotationCount(check(source).assembly?.program), 0);
    }
});

test("aliases leading to syntax stay available to Tsonic imports only", () => {
    for (const type of ["TypeReference", "{ f: FunctionAst }", "TypeAst"]) {
        const { assembly, diagnostics } = check(
            `
            import type { T } from "./types.js";
            function inspect<T>(): TypeAst { return ast<T>(); }
            export type Local = ${type};
            export { T as Public } from "./types.js";
            export type Plain = int32;
            export function read(value: T): void {}
            export function run(): void {}
        `,
            128,
            "export type T = " + type + ";",
        );
        const program = assembly?.program ?? null;
        assert.ok(program, JSON.stringify([...diagnostics]));
        assert.equal(api.onlyAlias(program), "Plain", type);
        assert.deepEqual(
            [...api.programEntries(program)].map(row => row.name),
            ["run"],
        );
    }
});
