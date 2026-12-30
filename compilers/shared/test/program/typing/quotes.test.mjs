import { addSchema, graphImports } from "../../project/graph-schema.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/loans.tsonic.ts", { roots: ["src/index.ts"] });
});

function checked(modules) {
    const project = api.createProject(false);
    addSchema(api, project);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 100000, 128, 1000000);
    for (const [name, source] of Object.entries(modules)) {
        api.addModule(project, "app", name + ".ts", Buffer.from(source + graphImports));
    }
    api.addRoot(project, "app", "entry.ts");
    const { assembly, diagnostics } = api.checkSource(project);
    const program = assembly?.program ?? null;
    assert.ok(program, JSON.stringify([...diagnostics].map(row => [row.code, row.site.start, row.site.end])));
    return program;
}

// The functions of the program without its arrows.
function functions(source) {
    const program = checked({ entry: source });
    return Array.from({ length: api.bodyCount(program) }, (_, i) => api.bodyText(program, i))
        .filter(name => name !== null)
        .sort();
}

function entries(modules) {
    const program = checked(modules);
    return Array.from({ length: api.entryCount(program) }, (_, i) => api.entryName(program, i)).sort();
}

const holds = "function holds<T>(test: ast<(x: T) => boolean>): string { return comptime(shown(test)); }\n";
const shown = "function shown(test: FunctionAst): string { return 'one'; }\n";
const run = body => shown + holds + body;

test("equal checked quotation trees select the same instance", () => {
    assert.deepEqual(
        functions(run("export function run(): string { return holds<int32>(x => x > 1) + holds<int32>(x => x > 1); }")),
        ["holds<int32>", "run"],
    );
    // The function around the call gives the types. With the same types it is the same instance.
    const around = "function around<T>(): string { return holds<T>(x => true); }\n";
    assert.deepEqual(
        functions(
            run(
                around +
                    "export function run(): string { return around<int32>() + around<int64>() + around<int32>(); }",
            ),
        ),
        ["around<int32>", "around<int64>", "holds<int32>", "holds<int64>", "run"],
    );
});

test("a forwarded quotation, an inline tree and a constant share one recursive instance", () => {
    const source = run(`
        const first: ast<(x: int32) => boolean> = x => x > 1;
        function recur<T>(q: ast<(v: T) => boolean>, n: int32): string {
            if (n > 0) return recur<T>(q, n - 1);
            return holds(q);
        }
        export function run(): string {
            const second: ast<(z: int32) => boolean> = z => (z > 1);
            return recur(first, 2) + recur(second, 3) + recur<int32>(y => y > 1, 0) + holds(first);
        }
    `);
    assert.deepEqual(functions(source), ["holds<int32>", "recur<int32>", "run"]);
});

test("the whole ordered list of quoted trees identifies an instance", () => {
    const source = `
        function pair(a: ast<(x: int32) => boolean>, b: ast<(x: int32) => boolean>): uint32 {
            return comptime(a.inputs.len()) + comptime(b.inputs.len());
        }
        const q: ast<(x: int32) => boolean> = x => x > 1;
        const r: ast<(x: int32) => boolean> = x => x > 2;
        export function run(): uint32 { return pair(q, q) + pair(q, r) + pair(r, q) + pair(q, x => x > 2); }
    `;
    assert.deepEqual(functions(source), ["pair", "pair", "pair", "run"]);
});

test("nothing of the function or the class around an arrow gives a further instance", () => {
    const around = "function around<U, N extends comptime<int32>>(): string { return holds<int32>(x => x > 18); }\n";
    assert.deepEqual(
        functions(run(around + "export function run(): string { return around<string, 3>() + around<int32, 4>(); }")),
        ["around<int32, 4>", "around<string, 3>", "holds<int32>", "run"],
    );
    const written = "function around<U>(): string { return holds((x: U) => true); }\n";
    assert.deepEqual(
        functions(run(written + "export function run(): string { return around<int32>() + around<int64>(); }")),
        ["around<int32>", "around<int64>", "holds<int32>", "holds<int64>", "run"],
    );
});

test("a function with an ast parameter and a function of the compiler are no entries of a library", () => {
    const library =
        shown.replace("function", "export function") + "export " + holds.replace("<T>", "").replace("x: T", "x: int32");
    assert.deepEqual(entries({ entry: library + "export function run(): int32 { return 1; }" }), ["run"]);
    // Each has an AST or the reference of a type somewhere in its inputs or its result.
    for (const form of [
        "give(): TypeAst { return ast<int32>(); }",
        "take(x: TypeAst): int32 { return 1; }",
        "refer(x: TypeReference): int32 { return 1; }",
        "list(x: { types: TypeReference[] }): int32 { return 1; }",
        "call(x: (type: TypeAst) => int32): int32 { return 1; }",
        "either(x: FunctionAst | null): int32 { return 1; }",
    ]) {
        assert.deepEqual(
            entries({
                entry: `function inspect<T>(): TypeAst { return ast<T>(); } export function ${form} export function run(): int32 { return 1; }`,
            }),
            ["run"],
            form,
        );
    }
    assert.deepEqual(
        entries({
            entry: 'export { holds, shown, plain } from "./other.js"; export function run(): int32 { return 1; }',
            other: library + "export function plain(): int32 { return 2; }",
        }),
        ["plain", "run"],
    );
});

test("an invalid call or transfer points back to the quoted declaration", () => {
    for (const [use, code] of [
        ["test(1)", "CALL01"],
        ["move(test)", "MOVE01"],
        ["test.clone()", "CAP04"],
    ]) {
        const source = `import { move } from "lang:ownership"; const test: ast<(x: int32) => boolean> = x => x > 1;
            export function run(): void { const bad = ${use}; }`;
        const project = api.createProject(false);
        addSchema(api, project);
        api.addModule(project, "app", "entry.ts", Buffer.from(source + graphImports));
        api.addRoot(project, "app", "entry.ts");
        const { diagnostics } = api.checkSource(project);
        assert.deepEqual(
            [...diagnostics].map(row => [row.code, row.site.start, row.related[0]?.start]),
            [[code, source.lastIndexOf("test"), source.indexOf("test")]],
        );
    }
});
