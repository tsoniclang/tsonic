import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient, inlineDeclarations } from "./build.mjs";
import { build } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";
import { storeCases } from "./bodies/execution/store-cases.mjs";

let api;
before(async () => {
    api = await compileClient("src/index.ts", { roots: ["test/program/payloads.tsonic.ts"] });
});

function check(content) {
    const result = api.checkSource(build(api, projectOf(content)));
    assert.deepEqual(
        [...result.diagnostics].map(d => [d.code, d.site.start, d.reason]),
        [],
        content.source,
    );
    assert.ok(result.assembly, JSON.stringify([result.issue, result.limit]));
    return result.assembly;
}

function read(source, inspect) {
    const assembly = check({ library: true, ambient: { app: ["lang:all"] }, source });
    return inspect(assembly.program, api.nextStamp(assembly));
}

for (const fixture of storeCases) {
    test(fixture.name, () => check(fixture.content));
}

test("callback inputs keep their argument position and exclude the receiver", () => {
    const prefix = `function inc(n: int32): int32 { return n+1; }`;
    const invoke = `invoke(n: int32, f: (x: int32) => int32): int32 { return f(n); }`;
    assert.equal(
        read(
            prefix + " function " + invoke + " export function run(): int32 { return invoke(2,inc); }",
            api.callbackTrace,
        ),
        "(-+)",
    );
    assert.equal(
        read(
            prefix +
                " class Reader { " +
                invoke +
                " } export function run(r: Reader): int32 { return r.invoke(2,inc); }",
            api.callbackTrace,
        ),
        "(-+)",
    );
});

test("an open callback input differs from a non-callable input", () => {
    const source = `function invoke(n: int32, f: (x: int32) => int32): int32 { return f(n); }
        export function run(f: (x: int32) => int32): int32 { return invoke(2,f); }`;
    assert.equal(read(source, api.callbackTrace), "(-?)");
});

const start = "async function task(): Task<int32> { return 2; } ";
test("a pending call needs an owner while another task runs", () => {
    const prefix = "export async function run(task: () => Task<int32>): Task<int32> ";
    assert.equal(read(prefix + "{ return await task(); }", api.callbackTrace), "()");
    assert.equal(
        read(prefix + "{ const first = task(); await task(); return await move(first); }", api.callbackTrace),
        "root()()",
    );
    const immediate = start + "export async function run(): Task<int32> ";
    assert.equal(
        read(immediate + "{ const first = task(); await task(); return await move(first); }", api.callbackTrace),
        "()()",
    );
});

function diagnosticsOf(text) {
    const result = api.checkSource(
        build(api, projectOf({ library: true, source: text, ambient: { app: ["lang:all"] } })),
    );
    return [...result.diagnostics].map(row => row.code);
}

test("a return, break or continue cannot leave a finally block", () => {
    for (const source of [
        "export function run(): int32 { try { return 1; } finally { return 2; } }",
        "export function run(n: int32): void { while (n > 0) { try {} finally { break; } } }",
        "export function run(n: int32): void { let i = n; while (i > 0) { i -= 1; try {} finally { continue; } } }",
        "export function run(): void { try {} finally { if (false) return; } }",
        "export function run(n: int32): void { try {} finally { while (n > 0) { try {} finally { break; } } } }",
        "export function run(n: int32): void { outer: while (n > 0) { try {} finally { break outer; } } }",
    ]) {
        assert.deepEqual(diagnosticsOf(source), ["FINALLY01"], source);
    }
    const accepted = `
        export function local(n: int32): int32 {
            let total = 0;
            try { if (n < 0) return -1; }
            finally {
                const add = (value: int32): int32 => { if (value > 4) return value; return value + 1; };
                total = add(total);
                outer: while (total < n) {
                    for (let i = 0; i < 3; i += 1) {
                        if (i === 1) continue;
                        if (i === 2) break outer;
                        total += 1;
                    }
                    break;
                }
            }
            return total;
        }
        export function* stream(): Sequence<int32> {
            try { yield 1; throw new Error("x"); } catch { yield 2; } finally {}
        }
        export function fails(): int32 {
            try { return 1; } finally { throw new Error("end"); }
        }
    `;
    assert.deepEqual(diagnosticsOf(accepted), []);
});

test("a finalizer that throws displaces the saved return", () => {
    const prefix = "export function run(): int32 { try { return 1; } finally { ";
    assert.equal(read(prefix + "const n: int32 = 2; } }", api.deliveryTrace), "return ");
    assert.equal(read(prefix + 'throw new Error("end"); } }', api.deliveryTrace), "displaced ");
});

test("delivery includes literal offers and successful waits", () => {
    assert.equal(read("export function* run(): Sequence<int32> { yield 1; }", api.deliveryTrace), "offer ");
    assert.equal(
        read(start + "export async function run(): Task<int32> { return await task(); }", api.deliveryTrace),
        "wait return ",
    );
});

test("a lost task points at its creator or the mandatory field", () => {
    const source = start + "export function run(): int32 { const unused = task(); return 1; }";
    const direct = read(source, api.loss);
    assert.equal(direct.field, null);
    assert.equal(direct.related.start, source.lastIndexOf("task()"));
    const box =
        start +
        `class Box { job: Task<int32>; constructor(job: owned<Task<int32>>) { this.job = move(job); } }
        export function run(): int32 { const unused = new Box(task()); return 1; }`;
    const nested = read(box, api.loss);
    assert.equal(nested.field, "job");
    assert.equal(nested.related.start, box.indexOf("job:"));
    assert.equal(read(start + "export async function run(): Task<int32> { return await task(); }", api.loss), null);
});

test("the selected clone is a call with its own read child", () => {
    const item = "class Item implements Clone { n: int32; constructor(n: int32) { this.n = n; } } ";
    const copy = "export function run(x: Item): Item { return x.clone(); }";
    assert.equal(read(item + copy, api.callbackTrace), "(-)");
    assert.equal(read("export function run(x: int32): int32 { return x.clone(); }", api.callbackTrace), "");
});

test("a literal supplying a branch keeps the identity used by its decision", () => {
    for (const value of ["true", "false"]) {
        check({
            library: true,
            ambient: { app: ["lang:all"] },
            source: "export function run(): int32 { return " + value + " ? 1 : 2; }",
        });
    }
});

test("a synchronous reader does not pass its formal or backing requirement back to the owner", () => {
    const source = `function count(values: int32[]): uint32 { return values.len(); }
        export function run(): uint32 { let xs: int32[] = [1]; xs.reserve(7); return count(xs); }`;
    const assembly = check({ library: true, ambient: { app: ["lang:all"] }, source });
    assert.equal(api.requirements(assembly.program, "xs"), "capacity read ");
    assert.equal(api.requirements(assembly.program, "values"), "input ");
});

test("returned views preserve backing even across a direct call and an open group", () => {
    const source = `function tail(values: int32[]): borrow<Slice<int32>,values> { return values.slice(1); }
        export function run(xs: int32[]): borrow<Slice<int32>,xs> { return tail(xs); }`;
    const assembly = check({ library: true, ambient: { app: ["lang:all"] }, source });
    assert.equal(api.requirements(assembly.program, "xs"), "backing ");
});

test("a private field and an infallible hook travel along owned edges", () => {
    const source = `import { drop } from "lang:classes";
        class Item { private n: int32; constructor() { this.n = 1; } @drop close(this: mut<Item>): void {} }
        class Box { x: Item; constructor() { this.x = new Item(); } }
        export function run(): void { const stored = new Box(); }`;
    const assembly = check({ library: true, ambient: { app: ["lang:all"] }, source });
    assert.equal(api.requirements(assembly.program, "stored"), "private hook ");
});

function deviceProject(source, messages = false) {
    const facts = {
        fails: false,
        reenters: false,
        thread: "program",
        requires: "nothing",
        inputs: [{ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
    };
    const device = { fails: false, reenters: false, thread: "any", requires: "nothing", device: true };
    const edge = inlineDeclarations(
        "export declare function each(f: (i: uint32) => void): void;" +
            "export declare function supports(name: string): boolean;" +
            "export declare function fail(message: string): void;",
        [
            { name: "each", id: "test#each", facts },
            { name: "supports", id: "test#supports", facts: { ...device, deviceRole: "has" } },
            { name: "fail", id: "test#fail", facts: { ...device, deviceRole: "fail" } },
        ],
    );
    const imports = messages ? 'import { each, supports, fail } from "./edge"; ' : 'import { each } from "./edge"; ';
    const modules = [
        { instance: "app", module: "entry", logical: "entry.ts", text: imports + source },
        { instance: "app", module: "edge", logical: "edge.ts", text: edge },
    ];
    return check({ library: true, roots: [["app", "entry"]], modules, ambient: { app: ["lang:all"] } });
}

test("a device-only closure exposes its data in capture order without host execution", () => {
    const project = deviceProject(`export function run(n: uint32, enabled: boolean): void {
        each(i => { if (enabled) { const x = i + n; } });
    }`);
    assert.equal(api.environmentWidth(project, 0), 2);
    const empty = deviceProject("export function run(): void { each(i => {}); }");
    assert.equal(api.environmentWidth(empty, 0), 0);
});

test("a selected host closure has an environment and a closure from another entry does not", () => {
    const project = check({
        library: true,
        source: `
            export function run(x: int32): int32 {
                const read = (): int32 => x;
                return read();
            }
            export function other(): int32 {
                const zero = (): int32 => 0;
                return zero();
            }
        `,
    });
    assert.equal(api.environmentWidth(project, 0), 1);
    assert.throws(() => api.environmentWidth(project, 1), /Closure environment was not selected/);
});

test("a named function keeps its unique identity through a stored kernel argument", () => {
    const project = deviceProject(`function visit(i: uint32): void {}
        export function run(): void {
            const saved: (i: uint32) => void = visit;
            each(saved);
        }`);
    assert.equal(api.kernels(project), "launch ");
});

test("a kernel helper invoked with different environments publishes both launches", () => {
    const project = deviceProject(`function relay(f: (n: uint32) => void): void { each(f); }
        export function run(): void { relay(i => {}); relay(i => {}); }`);
    assert.equal(api.kernels(project), "forward forward launch launch ");
});

test("a function captured by a device closure has a supplier before its call", () => {
    const project = deviceProject(`export function run(): void {
        const inner = (n: uint32): void => {};
        each(i => { inner(i); });
    }`);
    assert.equal(api.kernels(project), "launch capture ");
});

test("a fixed function passed to an ignoring helper has no device call", () => {
    const project = deviceProject(`function ignore(f: (i: uint32) => void): void {}
        export function run(): void {
            const inner = (n: uint32): void => {};
            each(i => { ignore(inner); });
        }`);
    assert.equal(api.uncalled(project), true);
    assert.equal(api.kernels(project), "launch layout ");
});

test("an uncalled capture keeps the layout of its own nested function", () => {
    const project = deviceProject(`function ignore(f: (i: uint32) => void): void {}
        export function run(): void {
            const leaf = (n: uint32): void => {};
            const inner = (n: uint32): void => { leaf(n); };
            each(i => { ignore(inner); });
        }`);
    assert.equal(api.kernels(project), "launch layout empty ");
});

test("a device construction, local and helper input share a layout without a kernel capture", () => {
    const project = deviceProject(`function apply(f: (x: uint32) => uint32, i: uint32): uint32 { return f(i); }
        export function run(): void {
            each(i => {
                const n: uint32 = i + 1;
                const add = (x: uint32): uint32 => x + n;
                apply(add, i);
            });
        }`);
    assert.equal(api.deviceLayouts(project), "1 1 0 1");
});

test("a capturing device function passed inline keeps a layout without an invocation", () => {
    const project = deviceProject(`function ignore(f: (x: uint32) => uint32): void {}
        export function run(): void {
            each(i => { const n: uint32 = i + 1; ignore(x => x + n); });
        }`);
    assert.equal(api.deviceLayouts(project), "1 1 0 0");
});

test("a captured function forwarded to a device helper keeps its original layout", () => {
    const project = deviceProject(`function apply(f: (x: uint32) => uint32, i: uint32): uint32 { return f(i); }
        export function run(k: uint32): void {
            const add = (x: uint32): uint32 => x + k;
            each(i => { apply(add, i); });
        }`);
    assert.equal(api.deviceLayouts(project), "0 1 1 0");
});

test("device has and fail expose the checked text at each input", () => {
    for (const [prefix, body] of [
        ["", 'if (supports("wide")) fail("empty");'],
        ['const flag = "wide"; const problem = "empty";', "if (supports(flag)) fail(problem);"],
        ["", 'const flag = "wide"; const text = "empty"; if (supports(flag)) fail(text);'],
    ]) {
        const project = deviceProject(prefix + " export function run(): void { each(i => { " + body + " }); }", true);
        assert.equal(api.deviceText(project), "wide empty ");
    }
});

test("a retained closure identifies the original host object with its data capture", () => {
    const project = deviceProject(`function ignore(f: (i: uint32) => uint32): void {}
        export function run(n: uint32): void {
            const scale = (i: uint32): uint32 => i * n;
            each(i => { ignore(scale); });
        }`);
    assert.equal(api.uncalled(project), true);
    assert.equal(api.kernels(project), "launch layout field ");
});

test("a conditional place owns an indexed result and a distinct selector in each arm", () => {
    const source =
        "export function run(a: int32[], b: int32[], left: boolean, i: uint32): int32 { return (left ? a : b)[i]; }";
    assert.equal(read(source, api.projectedChoice), true);
});

test("the first non-returning argument ends evaluation before handoff", () => {
    const declarations = `function stop(): never { throw new Error("end"); }
        function next(): int32 { return 1; }
        function take(a: int32, b: int32, c: int32): int32 { return a; }`;
    for (const [inputs, calls, effects] of [
        ["stop(), next(), next()", 1, 0],
        ["next(), stop(), next()", 2, 1],
        ["next(), next(), stop()", 3, 2],
    ]) {
        const source = declarations + ` export function run(): int32 { return take(${inputs}); }`;
        const trace = read(source, api.interruptedInputs);
        assert.equal(trace.split("call ").length - 1, calls);
        assert.equal(trace.replaceAll("call ", ""), "effect ".repeat(effects) + "stop ");
    }
});

test("an absent subject runs once before its fallback without a positive arm", () => {
    const source = `function left(): null { return null; }
        function right(): int32 { return 2; }
        export function run(): int32 { return left() ?? right(); }`;
    const trace = read(source, api.interruptedInputs);
    assert.equal(trace.split("call ").length - 1, 2);
    assert.equal(trace.replaceAll("call ", ""), "effect stop ");
});

test("a read argument borrows the copy made by the last operand of nested prefixes", () => {
    const source = `function pair(first: int32, second: mut<int32>): int32 {
            second += first;
            return first * 10 + second;
        }
        export function run(n: int32): int32 {
            let value = n;
            return pair(null ?? (null ?? value), value);
        }`;
    check({ library: true, ambient: { app: ["lang:all"] }, source });
});

test("a private coalescing operand always supplies its chosen function", () => {
    const source = `function call(f: () => void): int32 { f(); return 2; }
        function noop(): void {}
        export function run(): int32 { return comptime(call([(null ?? noop) ?? noop][0])); }`;
    check({ library: true, ambient: { app: ["lang:all"] }, source });
});

test("a specialized loop retains its false predicate when the body is unreachable", () => {
    read(
        `function f<T>(x: T): int32 { while (!has<{ v: int32 }>(x)) { return 4; } return x.v; }
        export function run(): int32 { return f(1) * 10 + f({ v: 2 }); }`,
        () => {},
    );
});

test("a never projection or interrupted comparison cannot control a branch", () => {
    read(
        `function stop(): never { throw new Error("end"); }
        export function test(x: { value: never }): void { if (x.value) {} }
        export function run(): int32 { return stop() > 0 ? 1 : 2; }`,
        () => {},
    );
});

test("a stopped list keeps only the elements installed before the failing operand", () => {
    for (const [parts, expected] of [
        ["stop(), ...a", "stop"],
        ["0, stop(), ...a", "input stop"],
        ["...a, stop(), ...a", "spread stop"],
        ["0, ...a, 2, stop(), ...a", "element spread element stop"],
    ]) {
        const source = `function stop(): never { throw new Error("no"); }
            export function run(): int32 {
                try { const a: int32[] = [1]; const xs: int32[] = [${parts}]; return xs[0]; }
                catch { return 7; }
            }`;
        assert.equal(read(source, api.interruptedList), expected);
    }
});

test("a projected coalescing choice reads the binding saved by its presence test", () => {
    for (const [type, suffix] of [
        ["{ value: int32 }", ".value"],
        ["int32[]", "[0]"],
    ]) {
        const source = `type T = ${type};
            export function run(a: T | null, b: T): int32 { return (a ?? b)${suffix}; }`;
        assert.equal(read(source, api.projectedPresence), true);
    }
});

test("owned patterns acquire authored names in the enclosing scope", () => {
    const source = type => `export function run(): int32 {
        const stock: ${type} = [1, 2, 3];
        const [first, , ...tail] = move(stock);
        return first + tail[0];
    }`;
    assert.equal(read(source("int32[]"), api.patternNames), "stock first hole tail checked first ");
    assert.equal(read(source("int32[3]"), api.patternNames), "stock first hole tail ");
    assert.equal(
        read(
            `export function run(): int32 {
            const stock = { first: 1, last: 2 };
            const { first, last } = move(stock);
            return first + last;
        }`,
            api.patternNames,
        ),
        "stock first last ",
    );
});

test("each advance borrows the whole cursor saved once by the traversal source", () => {
    const source = `
        import { operators } from "lang:arithmetic";
        class Walk {
            values: borrow<int32[], values>;
            i: uint32;
            constructor(values: int32[]) { this.values = values; this.i = 0; }
            [operators.next](this: mut<Walk>): borrow<int32 | null, values> {
                if (this.i === this.values.len()) return null;
                const position = this.i;
                this.i += 1;
                return this.values[position];
            }
        }
        class Bag {
            items: int32[];
            constructor() { this.items = [0, 1, 2]; }
            [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
        }
        export function run(): int32 {
            let total: int32 = 0;
            for (const item of new Bag()) {
                if (item === 0) continue;
                total += item;
            }
            return total;
        }`;
    assert.equal(read(source, api.cursorStorage), true);
});

const reader = `type Read = () => int32;
    class Reader {
        readonly read: origins<Read, read>;
        constructor(read: owned<Read>) { this.read = move(read); }
    }
    function one(): int32 { return 1; }
`;

function outsideReader(run, signature = "", input = null) {
    const facts = { fails: false, thread: "any", requires: "nothing", reenters: false };
    const edge = signature
        ? inlineDeclarations(signature, [
              { name: "pass", id: "test#pass", facts: { ...facts, inputs: input === null ? [] : [input] } },
          ])
        : "";
    const assembly = check({ library: true, ambient: { app: ["lang:all"] }, source: edge + reader + run });
    return api.outsideTrace(assembly.program);
}

test("outside supply keeps a generic transfer distinct from a concrete source of the same type", () => {
    const signature = "declare function pass<T>(value: owned<T>): T;";
    const input = { keeps: false, escapes: "result", calls: [] };
    assert.equal(
        outsideReader("export function run(): int32 { return pass(new Reader(one)).read(); }", signature, input),
        "crosses incoming independent ",
    );
    assert.equal(
        outsideReader(
            "export function run(other: Reader): int32 { return pass(new Reader(one)).read()+other.read(); }",
            signature,
            input,
        ),
        "crosses incoming supplied ",
    );
    assert.equal(
        outsideReader("export function run(): int32 { return pass().read(); }", "declare function pass(): Reader;"),
        "crosses incoming supplied ",
    );
});

test("outside supply requires independent stores even under generic transport", () => {
    assert.equal(
        outsideReader(
            "export function run(read: owned<Read>): int32 { return pass(new Reader(move(read))).read(); }",
            "declare function pass<T>(value: owned<T>): T;",
            { keeps: false, escapes: "result", calls: [] },
        ),
        "crosses incoming ",
    );
    assert.equal(
        outsideReader("export function run(): Reader | null { return null; }"),
        "crosses retained independent ",
    );
});

test("outside supply includes replacement through a concrete mutable input", () => {
    assert.equal(
        outsideReader(
            "export function run(): int32 { let r = new Reader(one); pass(r); return r.read(); }",
            "declare function pass(r: mut<Reader>): void;",
            { escapes: "no", calls: [] },
        ),
        "crosses incoming supplied ",
    );
});

test("outside supply follows callback parameters while retention includes private captures", () => {
    const input = { accepts: "native", keeps: true, calls: ["later"] };
    assert.equal(
        outsideReader(
            "function use(r: Reader): int32 { return r.read(); } export function run(): void { const r = new Reader(one); pass(move(() => use(r))); }",
            "declare function pass(fn: owned<() => int32>): void;",
            input,
        ),
        "crosses retained independent ",
    );
    assert.equal(
        outsideReader(
            "export function run(): void { pass((r: Reader) => r.read()); }",
            "declare function pass(fn: owned<(r: Reader) => int32>): void;",
            input,
        ),
        "crosses incoming supplied ",
    );
});

test("outside supply needs the original parameter in the input for generic result transport", () => {
    const run = "export function run(): int32 { return pass<Reader>().read(); }";
    assert.equal(outsideReader(run, "declare function pass<T>(): T;"), "crosses incoming supplied ");
    const other = "export function run(): int32 { return pass<Reader, Reader>(new Reader(one)).read(); }";
    assert.equal(
        outsideReader(other, "declare function pass<T, U>(value: owned<T>): U;", {
            keeps: false,
            escapes: "result",
            calls: [],
        }),
        "crosses incoming supplied ",
    );
});
