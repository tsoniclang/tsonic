import assert from "node:assert/strict";
import { test } from "node:test";

const dim = "class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable{}";

export function checkPrerequisites(client, check, accepted) {
    test("a forward alias and an inferred input use one declaration across modules", () => {
        const program = accepted(check({
            "entry.ts": `
                import { width } from "./public.js";
                type Outer = Inner;
                type Inner = Dim<width>;
                ${dim}
                export function run(v: Outer): uint32 { return width; }
            `,
            "public.ts": 'export { width } from "./source.js";',
            "source.ts": "export const width = uint32(4);",
        }));
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().constantCount(program), 1);
    });

    test("a checked call supplies an extent and its initializer stays private", () => {
        const program = accepted(check({ "entry.ts": `
            type Row = int32[size];
            const size: uint32 = width(2);
            function width(n: uint32): uint32 { return n * 2; }
            export function run(row: Row): int32 { return row[3]; }
        ` }));
        assert.equal(client().instanceCount(program), 1);
        // The published module value and the index operand. No private body operands.
        assert.equal(client().moduleConstantCount(program), 1);
        assert.equal(client().constantCount(program), 2);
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
            assert.equal(result.program, null);
            assert.deepEqual(result.diagnostics.map(d => [d.code, d.site.start]), [[code, text.indexOf(at)]], text);
            if (code === "CONST04") assert.deepEqual(result.diagnostics[0].related.map(r => r.start), [text.indexOf("1 / 0")]);
        }
    });

    test("a refusal while evaluating a header input stops publication", () => {
        const text = `${dim} type A = Dim<size>; const size: uint32 = 2 + 2; export function run(): void {}`;
        const result = check({ "entry.ts": text }, { steps: 0 });
        assert.equal(result.program, null);
        assert.deepEqual(result.diagnostics, []);
        assert.equal(result.limit.dimension, "evaluationSteps");
    });
}
