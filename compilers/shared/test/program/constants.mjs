import assert from "node:assert/strict";
import { test } from "node:test";

function constantInitializerTests(client, check, accepted) {
    test("module initializers share a single private helper and retain only the values", () => {
        const declarations = Array.from({ length: 100 }, (_, i) => `const n${i}: int32 = twice(${i});`).join("\n");
        const program = accepted(
            check(
                {
                    "entry.ts": `
            function twice(n: int32): int32 { return n + n; }
            ${declarations}
            export function run(): int32 { return n99; }
        `,
                },
                { instances: 2 },
            ),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().moduleConstantCount(program), 100);
        assert.equal(client().constantCount(program), 100);
    });

    test("a method outside the published program reads a nested aggregate", () => {
        const program = accepted(
            check({
                "entry.ts": `
            type Entry = { inner: { value: int32 } };
            function table(): Entry[2] { return [{ inner: { value: 3 } }, { inner: { value: 7 } }]; }
            class Reader {
                read(): int32 { return comptime(table())[1].inner.value; }
            }
            export function run(): int32 { return comptime(new Reader().read()); }
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().moduleConstantCount(program), 0);
    });

    test("a typed read in a skipped arm does not request the value", () => {
        accepted(
            check({
                "entry.ts": `
            const left: boolean = true || right;
            const right = left;
            const self: int32 = right ? 5 : self;
            export function run(): int32 { return self; }
        `,
            }),
        );
        const invalid = check({ "entry.ts": "const bad = true || missing; export function run(): void {}" });
        assert.deepEqual(
            invalid.diagnostics.map(d => d.code),
            ["BIND04"],
        );
    });

    test("inferred and evaluated cycles identify every read in order", () => {
        for (const [type, code] of [
            ["", "CONST01"],
            [": int32", "CONST02"],
        ]) {
            const text = `const x${type} = y; const y${type} = z; const z${type} = x; export function run(): void {}`;
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            const where = s => text.slice(s.start, s.end);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, where(d.site), d.related.map(where)]),
                [[code, "x", ["y", "z", "x"]]],
            );
        }
    });
}

function constantFailureTests(check, accepted) {
    test("an unused failed constant is diagnosed once, and an unrelated initializer still executes", () => {
        const text = "const one = 7/0; const two = one; const three = 1%0; export function run(): void {}";
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [
                ["CONST04", "one"],
                ["CONST04", "three"],
            ],
        );
    });

    test("a module constant cannot be moved even after learning its scalar value", () => {
        const result = check({ "entry.ts": "const n = 6; export function run(): int32 { return move(n); }" });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => d.code),
            ["MOVE01"],
        );
    });

    test("all requests draw from the same evaluation budget", () => {
        const setup = n =>
            check(
                {
                    "entry.ts":
                        Array.from({ length: n }, (_, i) => `const n${i}: int32 = 2 + 3;`).join("\n") +
                        "export function run(): void {}",
                },
                { steps: 20 },
            );
        accepted(setup(1));
        const result = setup(25);
        assert.equal(result.assembly, null);
        assert.equal(result.limit.dimension, "evaluationSteps");
    });

    test("a suspended read names the first declaration reached again and omits the path to it", () => {
        for (const [source, trail] of [
            ["const b: boolean = c; const c: boolean = b;", ["c", "b"]],
            ["const b = f(); function f(): boolean { return c; } const c = b;", ["f()", "c", "b"]],
            ["const b: boolean = b;", ["b"]],
        ]) {
            const text = "const a = b; " + source + " export function run(): void {}";
            const result = check({ "entry.ts": text });
            const where = s => text.slice(s.start, s.end);
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related.map(where)]),
                [["CONST02", text.indexOf("const b") + 6, trail]],
            );
        }
    });

    test("a direct static argument resolves its value across a type of the same name", () => {
        accepted(
            check({
                "entry.ts": `
            interface width {}
            const n = identity<width>();
            const width: uint32 = 4;
            function identity<N extends comptime<uint32>>(): uint32 { return N; }
            export function run(): uint32 { return n; }
        `,
            }),
        );
    });
}

function constantEvaluationTests(client, check, accepted) {
    test("a list evaluated only at compile time publishes its element layout once without its helper", () => {
        const program = accepted(
            check({
                "entry.ts": `
            class Item implements Copy { n: int32; constructor(n: int32) { this.n = n; } }
            const row: Item[] = [new Item(1), new Item(3)];
            function sum(): int32 { return row[0].n + row[1].n; }
            const result = sum();
            export function run(): int32 { return result; }
        `,
            }),
        );
        assert.equal(client().moduleConstantCount(program), 2);
        assert.equal(client().classCount(program), 1);
        assert.equal(client().instanceCount(program), 1);
    });

    test("early static calls use closed helpers and later calls reuse the same proof", () => {
        const program = accepted(
            check({
                "entry.ts": `
            type size = string;
            const size = uint32(3);
            const isText = matches<size>();
            const next = first<size>();
            const total = first<next>();
            function matches<T>(): boolean { return is<T>("abc"); }
            function first<N extends comptime<uint32>>(): uint32 { return second<N>() + 1; }
            function second<N extends comptime<uint32>>(): uint32 { return N; }
            export function run(): uint32 { return isText ? total + first<size>() : 0; }
        `,
            }),
        );
        assert.equal(client().moduleConstantCount(program), 4);
        assert.equal(client().instanceCount(program), 3);
    });

    test("an explicit operand skipped by its parent still runs, but skips its own disabled branch", () => {
        const text = "const ok = true || comptime(1/0===0); export function run(): void {}";
        const result = check({ "entry.ts": text });
        const where = s => text.slice(s.start, s.end);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, where(d.site), d.related.map(where)]),
            [["CONST04", "comptime(1/0===0)", ["1/0"]]],
        );
        const program = accepted(
            check({
                "entry.ts": `
            const ok = comptime(true || 1/0===0);
            const count = comptime(comptime(half(12)) + 1);
            function half(n: int32): int32 { return n / 2; }
            export function run(): int32 { return count; }
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().moduleConstantCount(program), 2);
        assert.equal(client().constantCount(program), 2);
    });

    test("a skipped explicit operand in a prerequisite is an independent request", () => {
        const text = `
            const n = true ? uint32(2) : comptime(uint32(1)/0);
            export function run(a: int32[n]): void {}
        `;
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [["CONST04", "comptime(uint32(1)/0)"]],
        );
    });
}

function constantRequestTests(client, check, accepted) {
    test("requests in ordinary functions retain no private helpers or runtime arguments", () => {
        const program = accepted(
            check({
                "entry.ts": `
            function twice(n: int32): int32 { return n + n; }
            function unused(): int32 { return comptime(twice(0)); }
            export function run(n: int32): int32 {
                const left = 20;
                const right = left + 1;
                return n + comptime(twice(right));
            }
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().moduleConstantCount(program), 0);
        for (const [expression, code] of [
            ["comptime(n)", "CONST03"],
            ["comptime(1/0)", "CONST04"],
        ]) {
            const text = `function unused(n: int32): int32 { return ${expression}; } export function run(): void {}`;
            const result = check({ "entry.ts": text });
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
                [[code, expression]],
            );
        }
    });

    test("bounds follow completed operands through immutable aliases and unselected arms", () => {
        for (const text of [
            "const n = 1 << count; const count: uint32 = 16 + 16;",
            "const n = false ? 1 << count : 0; const count: uint32 = 32;",
            "function amount(): uint32 { return 32; } function f(): int32 { const x = comptime(amount()); const count = x; return 1 << count; }",
        ]) {
            const result = check({ "entry.ts": text + " export function run(): void {}" });
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
                [["NUM04", "count"]],
            );
        }
        accepted(
            check({
                "entry.ts": `
            function previous(): int32 { return 2; }
            export function run(): int32 { const n = comptime(previous()); return comptime(n + 1); }
        `,
            }),
        );
    });

    test("a cycle of ordinary requests reports the original function and every call", () => {
        const text =
            "function f(): int32 { return comptime(g()); } function g(): int32 { return comptime(f()); } export function run(): void {}";
        const result = check({ "entry.ts": text });
        const where = s => text.slice(s.start, s.end);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, where(d.site), d.related.map(where)]),
            [["CONST02", "f", ["g()", "f()"]]],
        );
    });
}

function constantTemplateTests(client, check, accepted) {
    test("independent faults survive a binding failure and failed inputs never repeat their report", () => {
        const text = `
            const a = b; const b = 1 / 0; const c = b;
            const d = missing; const e = d; const f = e;
            const g: int32 = unknown; const h = g;
            const i = 3 % 0;
            export function run(): void {}
        `;
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [
                ["CONST04", "b"],
                ["BIND04", "missing"],
                ["BIND04", "unknown"],
                ["CONST04", "i"],
            ],
        );
    });

    test("an unused template proves its private operands without running them", () => {
        const program = accepted(
            check({
                "entry.ts": `
            function unused<T>(): int32 { return comptime(1 / 0); }
            export function run(): void {}
        `,
            }),
        );
        assert.equal(client().instanceCount(program), 1);
        assert.equal(client().constantCount(program), 0);
        const overlap = check({
            "entry.ts": `
            function both(a: mut<int32>, b: mut<int32>): boolean { return true; }
            function unused<T>(): boolean { let x = 1; return comptime(true || both(x, x)); }
            export function run(): void {}
        `,
        });
        assert.deepEqual(
            overlap.diagnostics.map(d => d.code),
            ["ACCESS03"],
        );
    });
}

function constantCallbackTests(check, accepted) {
    test("calling an input beside a constant can fail without tying the template to a thread", () => {
        function failure(call) {
            return check({
                "entry.ts": `
                class Item { @finish finish(this: owned<Item>): void {} }
                function f<T>(k: () => void): void {
                    const x = new Item();
                    const n = comptime(3);
                    ${call}
                    move(x).finish();
                }
                export function run(): void {}
            `,
            });
        }
        function thread(call) {
            return check({
                "entry.ts": `
                class Box { m<T>(k: () => void): int32 { const n = comptime(3); ${call} return n; } }
                function send<T extends Send>(value: T): void {}
                function demand(box: Box): void { send(box); }
                export function run(): void {}
            `,
            });
        }
        accepted(failure(""));
        accepted(thread(""));
        assert.deepEqual(
            failure("k();").diagnostics.map(d => d.code),
            ["FINISH02"],
        );
        accepted(thread("k();"));
    });
}

function constantPrivateTests(client, check, accepted) {
    test("only the application that supplied an invalid shift is related to its diagnostic", () => {
        const text = `
            function shift<T>(n: int32): int32 { return n << comptime(is<T>(true) ? 32 : 0); }
            export function run(n: int32): int32 { return shift<string>(n) + shift<boolean>(n); }
        `;
        const result = check({ "entry.ts": text });
        const where = s => text.slice(s.start, s.end);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, where(d.site), d.related.map(where)]),
            [["NUM04", "comptime(is<T>(true) ? 32 : 0)", ["n", "shift<boolean>(n)"]]],
        );
    });

    function free(operand) {
        return check({
            "entry.ts": `
            function read(n: int32): int32 { return n; }
            function change(n: mut<int32>): int32 { n += 1; return n; }
            function apply(f: () => int32): int32 { return f(); }
            function both(a: mut<int32>, b: mut<int32>): boolean { return true; }
            export function run(): boolean { let x = 1; return comptime(${operand}); }
        `,
        });
    }

    for (const input of ["x", "read(x)", "change(x)", "move(x)", "apply(() => x)"]) {
        test(`a private operand needs storage for ${input} only on the taken branch`, () => {
            const program = accepted(free(`true || ${input} === 1`));
            assert.equal(client().instanceCount(program), 1);
            const reached = free(`${input} === 1`);
            assert.deepEqual(
                reached.diagnostics.map(d => d.code),
                ["CONST03"],
            );
        });
    }

    test("an arrow created by a private operand still owes its capture to its next call", () => {
        const result = free("true || apply(() => move(x)) === 1");
        assert.deepEqual(
            result.diagnostics.map(d => d.code),
            ["ARROW02"],
        );
    });

    test("a skipped call still checks overlapping grants to the same runtime place", () => {
        const overlap = free("true || both(x, x)");
        assert.deepEqual(
            overlap.diagnostics.map(d => d.code),
            ["ACCESS03"],
        );
    });
}

export function checkConstants(client, check, accepted) {
    constantInitializerTests(client, check, accepted);
    constantFailureTests(check, accepted);
    constantEvaluationTests(client, check, accepted);
    constantRequestTests(client, check, accepted);
    constantTemplateTests(client, check, accepted);
    constantCallbackTests(check, accepted);
    constantPrivateTests(client, check, accepted);
}
