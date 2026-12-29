import assert from "node:assert/strict";
import { test } from "node:test";

export function storageTests(client, compile) {
    const proofs = source => [...client().storageProofs(compile(source))];
    const item = "class A { n: int32; constructor() { this.n = 0; } }";

    test("a borrowed union has whole storage only when that storage exists", () => {
        const read = type =>
            proofs(`${item}
            function value(x: A | int32): void {}
            export function run(x: owned<${type}>): void { value(x); }`);
        assert.deepEqual(read("A | int32"), ["whole"]);
        assert.deepEqual(read("A"), []);
    });

    test("a field write keeps the arm but whole replacement ends that proof", () => {
        const writes = middle =>
            proofs(`${item}
            export function run(x: owned<A | int32>): void {
                if (is<A>(x)) { x.n = 1; ${middle} x.n = 2; }
            }`);
        assert.ok(writes("").includes("stable"));
        assert.ok(!writes("x = new A();").includes("stable"));
    });

    test("a joint activation cannot move a saved loan to the call", () => {
        const grants = body =>
            proofs(`
            function two(a: mut<int32>, b: mut<int32>): void { a = 7; b = 8; }
            export function run(): void { let x: int32 = 1; let y: int32 = 2; ${body} }`);
        assert.ok(grants("two(x, y);").includes("joint"));
        assert.ok(grants("let xs: int32[] = [1, 2]; two(xs[0], xs[1]);").includes("joint"));
        assert.ok(!grants("let a: mut<int32> = x; let b: mut<int32> = y; two(a, b);").includes("joint"));
    });

    // Part 28. The ordinary and test decisions are adjacent for each reached bound.
    test("a closed subscript retains just its own acknowledgement through substitution and renumbering", () => {
        const program = compile(`
    import { Copy } from "lang:capabilities"; import { unsafe } from "lang:unsafe";
    function update<T extends Copy>(rows: mut<T[][]>, j: uint32, i: uint32, other: T[], k: uint32): void {
        unsafe(() => rows[j][i] = other[k]);
    }
    export function run(rows: mut<int32[][]>, j: uint32, i: uint32, other: int32[], k: uint32): void {
        update<int32>(rows, j, i, other, k);
    }
    export function add(values: mut<int32[]>, i: uint32, n: int32): int32 {
        unsafe(() => values[i] += n);
        return values[i];
    }
    `);
        // j and k stay checked in both modes. Only i is acknowledged.
        assert.deepEqual(client().elementChecks(program, "update"), [true, true, false, true, true, true]);
        // The read and write of += share a single bound. A following read has its own.
        assert.deepEqual(client().elementChecks(program, "add"), [false, true, true, true]);
    });
}
