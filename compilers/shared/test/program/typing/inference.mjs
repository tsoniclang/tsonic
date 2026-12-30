import assert from "node:assert/strict";
import { test } from "node:test";

function inferenceDomainTests(client, check, accepted) {
    test("typed arguments set the domain of earlier and later literals", () => {
        const program = accepted(
            check({
                "entry.ts": `
            function take<T>(a: T, b: T): void {}
            export function run(a: uint8): void {
                take(a, 255);
                take(255, a);
                take<uint8>(0, a);
                take(1, 2);
            }
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 3);
    });

    test("a literal tree in an array waits for the domain, an explicitly typed element fixes it", () => {
        const source = value => `
            function take<T>(a: T[], b: T): void {}
            export function run(x: int64): void { take([${value}], x); }
        `;
        accepted(check({ "entry.ts": source("1 + 2") }));
        const text = source("int32(3)");
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
            [["CALL06", text.indexOf("x);"), text.indexOf("[int32(3)]")]],
        );
    });

    test("a contradiction relates the later argument to the first argument that fixed the type", () => {
        for (const pair of ["u, i", "i, u", "1, 1.5", "1.5, 1"]) {
            const text = `
                function take<T>(a: T, b: T): void {}
                export function run(u: uint32, i: int32): void { take(${pair}); }
            `;
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["CALL06", text.indexOf(pair) + pair.indexOf(", ") + 2, text.indexOf(pair)]],
            );
        }
    });
}

function inferenceEquationTests(client, check, accepted) {
    test("a nominal input and its nested array supply both type and static equations", () => {
        const files = {
            "entry.ts": `
            class Box<T> {}
            function count<T, N extends comptime<uint32>>(a: Box<T[N]>): uint32 { return N; }
            export function run(a: Box<int32[3]>): uint32 {
                return count(a) + count<int32>(a) + count<int32, 3>(a);
            }
        `,
        };
        assert.equal(client().instanceCount(accepted(check(files))), 2);
    });

    test("a supplied type constructor can be expanded but an erased or missing input cannot be guessed", () => {
        const source = call => `
            class Box<T> {}
            type Wrap<T> = Box<T>;
            type Erase<T> = int32;
            function take<F extends typefn<1>, T>(x: F<T>): void {}
            export function run(x: Box<boolean>): void { ${call}; }
        `;
        const program = accepted(check({ "entry.ts": source("take<Box>(x); take<Wrap>(x); take<Box, boolean>(x)") }));
        // All three calls share take<Box, boolean>. The other instance is run.
        assert.equal(client().instanceCount(program), 2);
        for (const [call, binder] of [
            ["take(x)", "F extends"],
            ["take<Erase>(int32(1))", "T>(x: F"],
        ]) {
            const text = source(call);
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["CALL06", text.indexOf(call), text.indexOf(binder)]],
            );
        }
    });

    test("a result expectation is never an equation for a missing call input", () => {
        const text = "export function recur<T>(): T { return recur(); }";
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
            [["CALL06", text.indexOf("recur()"), text.indexOf("T>")]],
        );
    });
}

export function checkInference(client, check, accepted) {
    inferenceDomainTests(client, check, accepted);
    inferenceEquationTests(client, check, accepted);
}
