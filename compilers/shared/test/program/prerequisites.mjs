import assert from "node:assert/strict";
import { test } from "node:test";

const dim = "class Dim<N extends comptime<uint32>> implements Copy{}";

function prerequisiteModuleTests(client, check, accepted) {
    test("a forward alias and an inferred input use one declaration across modules", () => {
        const program = accepted(
            check({
                "entry.ts": `
                import { width } from "./public.js";
                type Outer = Inner;
                type Inner = Dim<width>;
                ${dim}
                export function run(v: Outer): uint32 { return width; }
            `,
                "public.ts": 'export { width } from "./source.js";',
                "source.ts": "export const width = uint32(4);",
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().constantCount(program), 1);
    });

    test("a checked call supplies an extent and its initializer stays private", () => {
        const program = accepted(
            check({
                "entry.ts": `
            type Row = int32[size];
            const size: uint32 = width(2);
            function width(n: uint32): uint32 { return n * 2; }
            export function run(row: Row): int32 { return row[3]; }
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        // The published module value and the index operand. No private body operands.
        assert.equal(client().moduleConstantCount(program), 1);
        assert.equal(client().constantCount(program), 2);
    });
}

function prerequisiteDependencyTests(check, accepted) {
    test("different methods share a required constant only within the same class application", () => {
        // The loop fits once within 500 steps. Two evaluations exceed the budget.
        for (const [declaration, read] of [
            ["= cost(N)", "C.x"],
            ["= cost(N) > 0", "C.x ? 1 : 0"],
            ['= cost(N) > 0 ? "a" : "b"', 'C.x === "a" ? 1 : 0'],
            [': int32 | string = cost(N) > 0 ? N : "b"', "is<int32>(C.x) ? 1 : 0"],
            [": int32[2] = [cost(N), N]", "C.x[0]"],
            [": Item = { value: cost(N) }", "get(C.x)"],
            ["= { item: { value: cost(N) } }", "C.x.item.value"],
            [": int32 | null = cost(N) > 0 ? null : N", "C.x ?? 1"],
            [": null = absent(cost(N))", "C.x === null ? 1 : 0"],
        ]) {
            const source = `
                function cost(n: int32): int32 { let sum = n; for (let i: int32 = 0; i < 20; i += 1) sum += i; return sum; }
                function absent(n: int32): null { if (n === 0) throw new Error("zero"); return null; }
                type Item = { value: int32 };
                function get(item: Item): int32 { return item.value; }
                class C<N extends comptime<int32>> {
                    static readonly x ${declaration};
                    first(): int32 { return ${read}; }
                    last(): int32 { return ${read}; }
                }`;
            const both = n =>
                check(
                    {
                        "entry.ts":
                            source +
                            `export function run(): int32 { return new C<2>().first() + new C<${n}>().last(); }`,
                    },
                    { steps: 500 },
                );
            accepted(both(2));
            assert.equal(both(5).limit?.dimension, "evaluationSteps", declaration);
        }
    });

    test("wrong domains and failed initializers are reported at the dependency that failed", () => {
        const fitting = `${dim} type A = Dim<size>; type B = A; const size: int32 = 4; export function run(): void {}`;
        accepted(check({ "entry.ts": fitting }));
        for (const [definition, code, at] of [
            ["int32 = -1", "CONST03", "size>"],
            ["boolean = true", "KIND03", "size>"],
            ["uint32 = true", "BODY02", "true"],
            ["uint32 = 1 / 0", "CONST04", "size:"],
            ["uint32 = missing", "BIND04", "missing"],
        ]) {
            const text = `${dim} type A = Dim<size>; type B = A; const size: ${definition}; export function run(): void {}`;
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start]),
                [[code, text.indexOf(at)]],
                text,
            );
            if (code === "CONST04") {
                assert.deepEqual(
                    result.diagnostics[0].related.map(r => r.start),
                    [text.indexOf("1 / 0")],
                );
            }
        }
    });
}

function prerequisiteBudgetTests(check) {
    test("an unrelated refusal does not spend the work of a completed body twice", () => {
        const body = "let x: int32 = 0; " + "x = x + 1; ".repeat(64) + "return x;";
        for (const source of [
            "function helper(): int32 { " +
                body +
                " } const a: int32 = helper(); export function main(): int32 { return a; }",
            "export function run(): int32 { " + body + " }",
        ]) {
            // Find the budget for the complete valid project, including verification and publication.
            const run = (value, work) =>
                check({ "entry.ts": source + " function wrong(): int32 { return " + value + "; }" }, { work });
            let low = 0,
                high = 16384;
            assert.ok(run("1", high).assembly?.program);
            while (low < high) {
                const work = (low + high) >>> 1;
                if (run("1", work).assembly?.program) {
                    high = work;
                } else {
                    low = work + 1;
                }
            }
            const refused = run("true", high);
            assert.equal(refused.limit, null);
            assert.deepEqual(
                refused.diagnostics.map(row => row.code),
                ["BODY02"],
            );
        }
    });

    test("the first step belongs to the first written request across a function and its arrows", () => {
        const arrow = "const f: () => int32 = () => comptime(g(1));";
        const later = "const a: int32 = comptime(g(2));";
        for (const [generic, body, first] of [
            [false, arrow + later, "g(1)"],
            [false, later + arrow, "g(2)"],
            [false, "const outer: () => int32 = () => { " + arrow + "return comptime(g(2)); };", "g(1)"],
            [true, arrow + later, "g(1)"],
            [false, "const a: int32 = comptime(g(comptime(g(1))));", "g(1)"],
        ]) {
            const text =
                "function g(x: int32): int32 { return x; } function use" +
                (generic ? "<T>" : "") +
                "(): void { " +
                body +
                " } export function run(): void { use" +
                (generic ? "<int32>" : "") +
                "(); }";
            const result = check({ "entry.ts": text }, { steps: 0 });
            assert.deepEqual(result.diagnostics, [], text);
            assert.equal(result.limit?.dimension, "evaluationSteps", text);
            assert.equal(result.limit.trail[0].start, text.indexOf(first), text);
            assert.ok(check({ "entry.ts": text }).assembly?.program, text);
        }
    });

    test("a refusal while evaluating a header input stops publication", () => {
        const text = `${dim} type A = Dim<size>; const size: uint32 = 2 + 2; export function run(): void {}`;
        const result = check({ "entry.ts": text }, { steps: 0 });
        assert.equal(result.assembly, null);
        assert.deepEqual(result.diagnostics, []);
        assert.equal(result.limit.dimension, "evaluationSteps");
    });
}

export function checkPrerequisites(client, check, accepted) {
    prerequisiteModuleTests(client, check, accepted);
    prerequisiteDependencyTests(check, accepted);
    prerequisiteBudgetTests(check);
}
