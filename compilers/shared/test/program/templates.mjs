import assert from "node:assert/strict";
import { test } from "node:test";

function templateExportTests(client, check, accepted) {
    test("an exported template has no runtime entry but its source is checked even when unused", () => {
        const text = "export function marker<T>(): int32 { return 11; }";
        const program = accepted(check({ "entry.ts": text }, { instances: 0 }));
        assert.equal(client().instanceCount(program), 0);
        assert.equal(client().constantCount(program), 0);
        assert.deepEqual(client().programEntries(program), []);
        const bad = check({ "entry.ts": text.replace("11", "false") });
        assert.deepEqual(
            bad.diagnostics.map(d => d.code),
            ["BODY02"],
        );
    });

    test("two types and repeated nested calls reserve one instance per closed application", () => {
        const files = {
            "entry.ts": `
            function marker<T>(): int32 { return 10; }
            function nested<T>(): int32 { return marker<T>() + 1; }
            export function run(): int32 { return nested<int32>() + nested<boolean>() + nested<int32>(); }
        `,
        };
        const program = accepted(check(files, { instances: 5 }));
        assert.equal(client().instanceCount(program), 5);
        // Each literal has a closed type and one source position shared by both applications.
        assert.equal(client().constantCount(program), 2);
        assert.deepEqual(
            Array.from(client().scalarWords(program)).sort((a, b) => a - b),
            [1, 10],
        );
        assert.equal(check(files, { instances: 4 }).limit.dimension, "instances");
    });

    test("discarded generic calls keep their declaration after non-task background work is removed", () => {
        const program = accepted(
            check({
                "entry.ts": `
                function pass<T>(value: owned<T>): T { return move(value); }
                function tail<T>(): int32 { return 1; }
                function discard<T>(value: owned<T>): int32 { pass<T>(move(value)); return tail<T>(); }
                export function run(task: owned<Task<void>>): void {
                    discard<int32>(1);
                    discard<Task<void>>(move(task));
                }
            `,
            }),
        );
        const bodies = Array.from({ length: client().instanceCount(program) }, (_, i) =>
            client().declaredCalls(program, i),
        ).filter(row => row.length > 0);
        assert.equal(bodies.length, 2);
        const [left, right] = bodies;
        assert.equal(Math.abs(left[0] - right[0]), 1);
        assert.deepEqual(left.slice(1), right.slice(1));
        const calls = left.filter((value, i) => i >= 3 && (i - 3) % 3 === 0 && value !== 0);
        assert.equal(new Set(calls).size, 2);
    });

    test("selection keeps each surviving local and call at its own position in the template", () => {
        for (const calls of ["visit<4>() + visit<8>()", "visit<8>() + visit<4>()"]) {
            const program = accepted(
                check({
                    "entry.ts": `
                    function use(x: int32): int32 { return x; }
                    function visit<N extends comptime<uint32>>(): int32 {
                        let total: int32 = 0;
                        if (N > 4) { const first: int32 = 1; total = use(first); }
                        const second: int32 = 2;
                        return total + use(second);
                    }
                    export function run(): int32 { return ${calls}; }
                `,
                }),
            );
            const sites = Array.from({ length: client().instanceCount(program) }, (_, i) =>
                client().templateSites(program, i),
            )
                .filter(row => row.length > 0)
                .sort((a, b) => a.length - b.length);
            assert.deepEqual(
                sites.map(row => row.length),
                [4, 8],
            );
            const [short, full] = sites;
            // Even the longer application can lose the condition that selected its branch.
            // The two locals and calls must remain distinct in the original template.
            assert.ok(full[1] < full[3]);
            assert.ok(full[5] < full[7]);
            assert.ok(short[0] < full[2]);
            assert.equal(short[1], full[3]);
            assert.ok(short[2] < full[6]);
            assert.equal(short[3], full[7]);

            const locals = Array.from({ length: client().instanceCount(program) }, (_, index) => ({
                index,
                sites: client().templateLocals(program, index),
            }))
                .filter(row => row.sites.length > 0)
                .sort((a, b) => a.sites.length - b.sites.length);
            assert.deepEqual(
                locals.map(row => row.sites.length),
                [4, 8],
            );
            const [{ index, sites: small }, { sites: large }] = locals;
            for (const k of [0, 2]) {
                assert.ok(small[k] < large[k + 4]);
                assert.equal(small[k + 1], large[k + 5]);
                assert.ok(large[k + 1] < large[k + 5]);
            }
            assert.equal(client().droppedSites(program, index, large[1], large[3], full[5]), true);
            for (const binding of [true, false]) {
                assert.throws(() => client().generatedSite(program, index, binding), /Missing original position/);
            }
        }
    });

    test("generated locals and empty blocks have no original in either call order", () => {
        const cases = [
            {
                binding: true,
                source: `function visit<T>(x: owned<T | null>): T {
                    if (x === null) throw new Error("absent");
                    return move(x);
                }`,
                calls: ["visit<boolean | int32>(true);", "visit<int32>(3);"],
            },
            {
                binding: false,
                source: `function visit<T extends Copy>(x: T | null): int32 {
                    switch (x) {
                        case null: return 1;
                        case has<{ a: int32 }>: return x.a;
                        default: return 3;
                    }
                }`,
                calls: ["visit<{ a: int32 }>({ a: 5 });", "visit<int32>(1);"],
            },
        ];
        for (const { binding, source, calls } of cases) {
            const byOrder = [calls, [...calls].reverse()].map(order => {
                const program = accepted(
                    check({
                        "entry.ts": source + " export function run(): void { " + order.join(" ") + " }",
                    }),
                );
                const rows = [];
                for (let i = 0; i < client().instanceCount(program); i++) {
                    const positions = client().templateSuffix(program, i, binding);
                    if (positions.length === 0) {
                        continue;
                    }
                    if (positions[0] > 0) {
                        assert.throws(() => client().generatedSite(program, i, binding), /Missing original position/);
                    }
                    rows.push(positions);
                }
                rows.sort((a, b) => a[0] - b[0]);
                assert.deepEqual(
                    rows.map(row => row[0]),
                    [0, 1],
                );
                return rows;
            });
            assert.deepEqual(byOrder[0], byOrder[1]);
        }
    });

    test("each application with a distinct quotation is counted once", () => {
        const quoted = accepted(
            check(
                {
                    "entry.ts": `
                function answer(test: ast<(x: int32) => boolean>): uint32 { return comptime(test.inputs.len()); }
                export function run(): uint32 { return answer(x => x > 0) + answer(x => x < 0) + answer(x => x > 0); }
            `,
                },
                { schema: true },
            ),
        );
        assert.deepEqual(client().templateOmissions(quoted), [2, 2, 0, 0]);
        assert.deepEqual(client().templatePresence(quoted, "answer"), [0, 2]);
    });

    test("two projected calls and their views give two reasons for a single omitted application", () => {
        const projected = accepted(
            check({
                "entry.ts": `
                import { Clone } from "lang:capabilities";
                import { has } from "lang:comptime";
                class Token {}
                function twice<U extends Clone>(x: U): U { return x.clone(); }
                function display<T>(x: T): int32 {
                    if (has<Clone>(x)) {
                        const a: T = twice(x);
                        const b: T = twice(x);
                        return 1;
                    }
                    return 2;
                }
                export function run(): int32 {
                    return display<int32 | Token>(1) + display<int32 | Token>(new Token());
                }
            `,
            }),
        );
        assert.deepEqual(client().templateOmissions(projected), [1, 0, 1, 1]);
    });

    test("an omitted selection stays outside a shared proof of the same definition in either order", () => {
        const calls = ["display<int32>(1)", "display<int32 | Token>(1)", "display<boolean>(true)"];
        for (const order of [calls, [...calls].reverse()]) {
            const program = accepted(
                check({
                    "entry.ts": `
                import { Clone } from "lang:capabilities";
                import { has } from "lang:comptime";
                class Token {}
                function twice<U extends Clone>(x: U): U { return x.clone(); }
                function display<T>(x: T): int32 {
                    if (has<Clone>(x)) {
                        const a: T = twice(x);
                        return 1;
                    }
                    return 2;
                }
                export function run(): int32 { return ${order.join(" + ")}; }
                `,
                }),
            );
            assert.deepEqual(client().templateOmissions(program), [1, 0, 1, 1]);
            assert.deepEqual(client().templatePresence(program, "display"), [2, 1]);
        }
    });

    test("receiver annotations are independent of ordinary parameter zero", () => {
        accepted(
            check({
                "entry.ts": `
                class Counter<T> {
                    value: int32;
                    constructor() { this.value = 0; }
                    clear(this: mut<Counter<T>>): void { this.value = 0; }
                    count(): int32 { return this.value; }
                }
                export function run(): int32 {
                    let counter = new Counter<boolean>();
                    counter.clear();
                    return counter.count();
                }
            `,
            }),
        );
    });

    test("a joined end belongs to the arrow that owns the input", () => {
        const program = accepted(
            check({
                "entry.ts": `
                class File { @drop close(this: mut<File>): void {} }
                function visit<T>(x: owned<T>): void {
                    const finish = (arg: owned<T>): void => {};
                    finish(move(x));
                }
                export function run(): void { visit<int32>(3); visit<File>(new File()); }
            `,
            }),
        );
        assert.deepEqual(client().templateOmissions(program), [0, 0, 0, 0]);
        assert.deepEqual(client().joinedArrows(program), [1, 1, 0]);
    });

    test("a failing bound call stays on its own arrow when the other arrow has the same signature", () => {
        const program = accepted(
            check({
                "entry.ts": `
                interface Rule { score(n: int32): int32; echo(n: int32): int32; }
                class First implements Rule {
                    score(n: int32): int32 { return n; }
                    echo(n: int32): int32 { return n; }
                }
                class Second implements Rule {
                    score(n: int32): int32 { if (n < 0) throw new Error("negative"); return n; }
                    echo(n: int32): int32 { return n; }
                }
                function visit<R extends Rule>(rule: R): int32 {
                    const echo = (r: R): int32 => r.echo(1);
                    const score = (r: R): int32 => r.score(2);
                    return echo(rule) + score(rule);
                }
                export function run(): int32 { return visit(new First()) + visit(new Second()); }
            `,
            }),
        );
        assert.deepEqual(client().joinedArrows(program), [2, 0, 1]);
    });

    function pathsAt(calls, tail) {
        const program = accepted(
            check({
                "entry.ts": `
                    function use(f: () => int32): int32 { return f(); }
                    function visit<N extends comptime<uint32>>(): int32 {
                        let total: int32 = 0;
                        if (N > 4) { total = use(() => 1); }
                        ${tail}
                    }
                    export function run(): int32 { return ${calls}; }
                `,
            }),
        );
        return Array.from({ length: client().instanceCount(program) }, (_, i) => client().templatePaths(program, i))
            .filter(row => row.length > 0)
            .sort((a, b) => a.length - b.length);
    }

    test("a surviving arrow keeps its position when an earlier arrow disappears", () => {
        for (const calls of ["visit<4>() + visit<8>()", "visit<8>() + visit<4>()"]) {
            assert.deepEqual(pathsAt(calls, "return total + use(() => 2);"), [
                [0, 2],
                [0, 1, 2],
            ]);
        }
    });

    test("positions in the whole template exclude dead arrows and include nested arrows", () => {
        const tail = `
            if (false) { total = use(() => 3); }
            return total + use(() => { const inner = (): int32 => 2; return inner(); });
        `;
        assert.deepEqual(pathsAt("visit<4>() + visit<8>()", tail), [
            [0, 2, 3],
            [0, 1, 2, 3],
        ]);
    });

    test("recursive templates use symbolic calls in the proof and bounded closed calls in the program", () => {
        const main = "export function run(): void { again<int32>(); }";
        const same = "function again<T>(): void { again<T>(); }";
        const program = accepted(check({ "entry.ts": same + main }, { instances: 2 }));
        assert.equal(client().instanceCount(program), 2);
        const growing = "class Box<T> {} function again<T>(): void { again<Box<T>>(); }";
        for (const root of [main, main.replace("export ", "")]) {
            const result = check({ "entry.ts": growing + root }, { instances: 6 });
            assert.equal(result.limit.dimension, "instances");
            assert.equal(result.limit.used, 6);
        }
    });
}

function templateClassTests(client, check, accepted) {
    test("two class applications have independent constructors, stored fields and methods", () => {
        const files = {
            "entry.ts": `
            class Box<T extends Copy> {
                value: T;
                constructor(value: T) { this.value = value; }
                get(): T { return this.value; }
            }
            export function run(): int32 {
                const a = new Box<boolean>(true);
                const b = new Box<int32>(42);
                return a.get() ? b.get() : 0;
            }
        `,
        };
        const program = accepted(check(files));
        assert.equal(client().instanceCount(program), 5);
        assert.equal(client().classCount(program), 2);
    });

    test("a static call on another generic class supplies no enclosing type arguments", () => {
        const files = {
            "entry.ts": `
            class Q<T> { static show(): int32 { return 1; } }
            class V<U> { read(): int32 { return (Q).show(); } }
            export function run(): int32 { return new V<boolean>().read(); }
        `,
        };
        assert.equal(client().instanceCount(accepted(check(files))), 3);
    });

    test("a type test requires a value type at the written argument, including through another template", () => {
        const probe = "function probe<T>(): boolean { return is<T>(1); }";
        const relay = "function relay<U>(): boolean { return probe<U>(); }";
        const root = "export function run(): boolean { return relay<void>(); }";
        for (const text of [probe + relay + root, root + relay + probe]) {
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start]),
                [["SIG01", text.indexOf("void")]],
            );
        }
    });

    test("explicit copy permission is insufficient for an implicit copy bound in a call", () => {
        const declaration = "class Item implements Clone {} function f<T extends Copy>(): void {}";
        const root = "export function run(): void { f<Item>(); }";
        for (const text of [declaration + root, root + declaration]) {
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["BOUND01", text.indexOf("<Item>") + 1, text.indexOf("T extends")]],
            );
        }
    });
}

function templateStaticArgumentTests(client, check, accepted) {
    test("a generic fixed index is checked against each concrete extent at the source index", () => {
        const source = length => `
            import { comptime } from "lang:comptime";
            function first<N extends comptime<uint32>>(a: int32[N]): int32 { return a[0]; }
            export function run(a: int32[${length}]): int32 { return first<${length}>(a); }
        `;
        const text = source(0);
        const rejected = check({ "entry.ts": text });
        const index = text.indexOf("a[0]");
        assert.equal(rejected.assembly, null);
        assert.deepEqual(
            rejected.diagnostics.map(d => [d.code, d.site.start, d.related.map(r => r.start), d.expected, d.actual]),
            [["INDEX01", index + 2, [index, text.indexOf("first<0>")], 0, 0]],
        );
        const acceptedOne = accepted(check({ "entry.ts": source(1) }));
        assert.equal(client().instanceCount(acceptedOne), 2);
    });

    test("explicit static arguments use the binder domain and share identical closed applications", () => {
        const source = argument => `
            function number<N extends comptime<int8>>(): int8 { return N; }
            function flag<B extends comptime<boolean>>(): boolean { return B; }
            export function run(): int8 { return flag<false>() ? number<-128>() : number<${argument}>(); }
        `;
        const program = accepted(check({ "entry.ts": source("-128") }));
        assert.equal(client().instanceCount(program), 3);
        for (const argument of ["-129", "128", "true"]) {
            const text = source(argument);
            const rejected = check({ "entry.ts": text });
            assert.equal(rejected.assembly, null);
            assert.deepEqual(
                rejected.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["KIND03", text.lastIndexOf(argument), text.indexOf("N extends")]],
            );
        }
    });

    test("a delayed count error relates the call that fixed the forwarded length", () => {
        const text = `
            function build<N extends comptime<uint32>>(): void { const made: int32[N] = [1, 2]; }
            function relay<M extends comptime<uint32>>(): void { build<M>(); }
            export function run(): void { relay<3>(); relay<3>(); }
        `;
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start, d.expected, d.actual]),
            [["CALL02", text.indexOf("[1, 2]"), text.indexOf("relay<3>"), 3, 2]],
        );
    });
}

function templateOwnershipTests(check, accepted) {
    test("an open finish obligation is checked at the requesting application", () => {
        for (const bound of ["Clone", "Copy"]) {
            accepted(check({ "entry.ts": `export function discard<T extends ${bound}>(x: owned<T>): void {}` }));
        }
        const text = "export function discard<T>(x: owned<T>): void {}";
        accepted(check({ "entry.ts": text }));
        const call = "discard<Tx>(new Tx())";
        const request =
            text + " class Tx { @finish end(this:owned<Tx>):void{} } export function run():void{" + call + ";}";
        const result = check({ "entry.ts": request });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
            [["FINISH02", request.indexOf(call), text.indexOf("}")]],
        );
        accepted(
            check({
                "entry.ts": `
            export function empty<T>(a: owned<T[0]>): void {}
            export function pass<T>(value: owned<T>): T { return move(value); }
        `,
            }),
        );
    });

    test("a local dimension has one meaning in annotations, calls, constructors and factories", () => {
        const files = {
            "entry.ts": `
            import { comptime } from "lang:comptime";
            class Tag<N extends comptime<uint32>> {
                static from<M extends comptime<uint32>>(): Tag<M> { return new Tag<M>(); }
            }
            function size<N extends comptime<uint32>>(): uint32 { return N; }
            export function run(flag: boolean): uint32 {
                const n: uint32 = 1 + 1;
                if (flag) { new Tag<n>(); }
                const a: int32[n] = [1, 2];
                const b: Tag<n> = Tag.from<n>();
                return size<n>();
            }
        `,
        };
        accepted(check(files));
    });

    test("static use needs a live constant on every continuing path", () => {
        const example = statement => `
            function size<N extends comptime<uint32>>(): uint32 { return N; }
            export function run(flag: boolean): uint32 {
                const n = uint32(2);
                ${statement}
                return size<n>();
            }
        `;
        accepted(check({ "entry.ts": example("if (flag) { move(n); return 0; }") }));
        for (const statement of ["move(n);", "if (flag) { move(n); }"]) {
            const text = example(statement);
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["LOCAL01", text.indexOf("<n>") + 1, text.indexOf("n = uint32")]],
            );
        }
    });
}

function templateArithmeticTests(check, accepted) {
    test("an applied count is checked through arithmetic and the diagnostic retains both origins", () => {
        const source = (n, operation) => `
            function scale<N extends comptime<uint32>>(v: int32): int32 {
                let x = v;
                ${operation}
            }
            export function run(): int32 { return scale<${n}>(1); }
        `;
        for (const operation of ["return x << (N + 1);", "x <<= (N + 1); return x;"]) {
            accepted(check({ "entry.ts": source(30, operation) }));
            const text = source(31, operation);
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related.map(r => r.start), d.expected, d.actual]),
                [["NUM04", text.indexOf("(N + 1)"), [text.indexOf("x <<"), text.indexOf("scale<31>")], 31, 32]],
            );
        }
    });

    test("a static subscript checks arithmetic before its array bound", () => {
        const source = n => `
            import { comptime } from "lang:comptime";
            function last<N extends comptime<uint32>>(a: int32[N]): int32 { return a[N - 1]; }
            export function run(a: int32[${n}]): int32 { return last<${n}>(a); }
        `;
        accepted(check({ "entry.ts": source(1) }));
        const text = source(0);
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related.map(r => r.start), d.expected, d.actual]),
            [["CONST03", text.indexOf("N - 1"), [text.indexOf("last<0>")], "uint32", null]],
        );
        const outside = source(1).replace("N - 1", "N + 1");
        const bounded = check({ "entry.ts": outside });
        assert.equal(bounded.assembly, null);
        assert.deepEqual(
            bounded.diagnostics.map(d => [d.code, d.site.start, d.related.map(r => r.start), d.expected, d.actual]),
            [["INDEX01", outside.indexOf("N + 1"), [outside.indexOf("a[N"), outside.indexOf("last<1>")], 1, 2]],
        );
    });
}

function templateOpenBooleanTests(check, accepted) {
    test("open Boolean evidence keeps both edges and a closed index checks its actual value", () => {
        const files = index => ({
            "entry.ts": `
            import { comptime } from "lang:comptime";
            function get<B extends comptime<boolean>, N extends comptime<uint32>>(a: int32[4]): int32 {
                return B ? a[N] : 0;
            }
            export function run(a: int32[4]): int32 {
                return get<true, ${index}>(a) + get<false, 0>(a);
            }
        `,
        });
        accepted(check(files(3)));
        const bad = files(4);
        const text = bad["entry.ts"];
        const result = check(bad);
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related.map(r => r.start)]),
            [["INDEX01", text.indexOf("N]"), [text.indexOf("a[N]"), text.indexOf("get<true")]]],
        );
        const open = check({
            "entry.ts": `
            import { comptime } from "lang:comptime";
            function choose<B extends comptime<boolean>>(): int32 {
                let n: int32;
                if (B) n = 42;
                return n;
            }
            export function run(): int32 { return choose<true>(); }
        `,
        });
        assert.equal(open.assembly, null);
        assert.deepEqual(
            open.diagnostics.map(d => d.code),
            ["LOCAL01"],
        );
    });
}

export function checkTemplates(client, check, accepted) {
    templateExportTests(client, check, accepted);
    templateClassTests(client, check, accepted);
    templateStaticArgumentTests(client, check, accepted);
    templateOwnershipTests(check, accepted);
    templateArithmeticTests(check, accepted);
    templateOpenBooleanTests(check, accepted);
}
