import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { foreign, lent, marker, moduleOf, quiet } from "../support/foreign.mjs";
import { compile, execute, exercise, inert, sandbox, text, write } from "../support/project.mjs";

test("signed minimum is guarded before C abs and the acknowledged call has no runtime closure", () => {
    const functions = [
        { declaration: "abs(x: int32): int32", parameters: { x: { escapes: "no", requires: "minimum" } } },
    ];
    const program = `
        import { abs } from "./foreign.js";
        export function magnitude(x: int32): int32 | null {
            if (x === -2147483648) return null;
            return unsafe(() => abs(x));
        }
    `;
    const prepare = cwd => {
        const headers = join(dirname(process.execPath), "../include/node");
        const file = fileURLToPath(new URL("../support/magnitude.c", import.meta.url));
        const link = process.platform === "darwin" ? ["-bundle", "-undefined", "dynamic_lookup"] : ["-shared"];
        execFileSync(
            "cc",
            ["-std=c11", "-Wall", "-Werror", "-fPIC", ...link, "-I", headers, file, "-o", "magnitude.node"],
            { cwd },
        );
    };
    const native = `
        import { createRequire } from "node:module";
        const native = createRequire(import.meta.url)("./magnitude.node");
        export let calls = 0;
        export function abs(x) { calls++; return native.magnitude(x); }
    `;
    const output = foreign(program, ["magnitude"], functions, { native, prepare });
    inert(output);
    assert.doesNotMatch(text(output, output.manifest.exports[0].module), /unsafe|=>|function\s*\(/);
    exercise(
        output,
        `
        import { calls } from "./provided.js";
        assert.equal(api.magnitude(-2147483648), null);
        assert.equal(calls, 0);
        assert.equal(api.magnitude(-42), 42);
        assert.equal(calls, 1);
        assert.equal(api.magnitude(2147483647), 2147483647);
        assert.equal(calls, 2);
    `,
    );
});

const functions = [
    {
        declaration: "write(x: mut<int32>, fail: boolean): void",
        rules: { fails: true },
        parameters: { x: { ...lent, writes: ["replace", "replace"] }, fail: lent },
    },
    {
        declaration: "address(x: mut<int32>): mut<int32>",
        parameters: { x: { escapes: "result", writes: ["contents", "none"] } },
    },
    {
        declaration: "call(cb: () => int32): int32",
        rules: { fails: true, reenters: true },
        parameters: { cb: { ...lent, calls: ["during", "repeated"], accepts: "passes" } },
    },
    {
        declaration: "register(cb: owned<() => int32>): void",
        parameters: { cb: { ...lent, keeps: true, calls: ["later", "repeated"], accepts: "native" } },
    },
];
const program = `
    import { write, address, call, register } from "./foreign.js";
    class Pair {
        a: int32; b: int32;
        constructor() { this.a = 0; this.b = 0; }
    }
    function add(x: mut<int32>): void { x += 1; }
    export function amend(box: mut<Pair>, fail: boolean): void { write(box.a, fail); }
    export function locate(box: mut<Pair>): void { add(address(box.b)); }
    export function now(x: int32): int32 { return call(() => x); }
    export function later(x: owned<int32>): void { register(move(() => x)); }
`;
const names = ["amend", "locate", "now", "later"];
const native = `
    export const error = new Error("native failure");
    export let saved;
    export function write(base, key, fail) { base[key] += 1; if (fail) throw error; }
    export function address(base, key, out) { out[0] = key; return base; }
    export function call(cb) { return cb(); }
    export function register(cb) { saved = cb; }
`;

test("a native file gets the actual location, keeps an owned function and snapshots its failure", () => {
    const output = foreign(program, names, functions, { native });
    assert.deepEqual(
        output.manifest.bindings.map(({ name, specifier }) => [name, specifier]),
        ["write", "address", "call", "register"].map(name => [name, "../provided.js"]),
    );
    exercise(
        output,
        `
        import { saved, error } from "./provided.js";
        const pair = { a: 40, b: 4 }, place = { pair };
        api.amend(place, "pair", false); assert.deepEqual(pair, { a: 41, b: 4 });
        assert.throws(() => api.amend(place, "pair", true), e => {
            const text = error.message;
            error.message = "changed";
            return e.cause === error && e.message === text;
        });
        assert.deepEqual(pair, { a: 42, b: 4 });
        api.locate(place, "pair"); assert.deepEqual(pair, { a: 42, b: 5 });
        assert.equal(api.now(7), 7);
        assert.equal(saved, undefined);
        api.later(42);
        assert.equal(saved(), 42);
        saved.release?.();
    `,
    );
});

test("a reached declaration without a binding is refused at the first demand", () => {
    const none = foreign(program, names, functions, { reject: /JS_PROVIDER write has no JavaScript provider/ });
    assert.match(none.stderr, /^main\.ts:\d+:\d+ JS_PROVIDER /);
    const missing = foreign(
        'import { read } from "./foreign.js"; export function run(): int32 { return read(); }',
        ["run"],
        [{ declaration: "read(): int32" }],
        { native: "export function other() { return 1; }", reject: /foreign\.ts:/ },
    );
    assert.match(missing.stderr, /read/);
    // An unbound function that nothing calls needs no provider.
    foreign(
        'import { a } from "./foreign.js"; export function run(): int32 { return a(); }',
        ["run"],
        [{ declaration: "a(): int32" }],
        { native: "export const a = () => 1;", header: `attr(${marker(quiet)}); export declare function b(): int32;` },
    );
});

test("named, local, explicit and star exports supply bindings without running the file", () => {
    const list = ["a", "b", "c", "d", "e", "f", "g"],
        used = list.map(name => name + "()").join(" + ");
    const functions = list.map(name => ({ declaration: name + "(): int32" }));
    const output = foreign(
        `import { ${list.join(", ")} } from "./foreign.js"; export function sum(): int32 { return ${used}; }`,
        ["sum"],
        functions,
        {
            native: `export const a = () => 1, b = () => 2; export function c() { return 3; }
            const local = () => 4; export { local as d }; export { e } from "./more.mjs"; export async function other() {}
            export * from "./more.mjs"; console.log("loaded");`,
            prepare: cwd => write(cwd, "more.mjs", "export const e = () => 5, f = () => 6, g = () => 7;"),
        },
    );
    assert.equal(
        execute(
            output.cwd,
            `const { sum } = await import("./out/${output.manifest.exports[0].module}"); console.log(sum());`,
        ).stdout,
        "loaded\n28\n",
    );
});

test("each overload owns its native marker and both select the same export", () => {
    const signatures = ["string", "int32"].map(type => ({
        declaration: "size(value: " + type + "): int32",
        parameters: { value: lent },
    }));
    const files = {
        ...moduleOf("native", signatures, "", "./provided.js"),
        "main.ts": 'import { size } from "./native"; export function both(): int32 { return size("abc") + size(4); }',
        "provided.js": "export const size = value => value.length ?? value;",
    };
    exercise(compile(files, { names: ["both"] }), "assert.equal(api.both(), 7);");
    const missing = files["native.ts"]
        .split("\n")
        .filter((_, index) => index !== 4)
        .join("\n");
    compile({ ...files, "native.ts": missing }, { names: ["both"], reject: /^native\.ts:5:\d+ EXTERNAL01 / });
});

test("the shared checker refuses misplaced, incomplete or malformed source evidence", () => {
    const make = (directive, reject) =>
        compile(
            {
                "main.ts": 'import { run } from "./native"; export function main(): void { run(1); }',
                "native.ts": `import { attr, native } from "lang:attributes";
${directive}
export declare function run(value: int32): void;`,
            },
            { reject },
        );
    make(`attr(${marker(quiet)}, { other: ${marker(lent)} });`, /^native\.ts:2:\d+ ATTR02 /);
    make("", /^native\.ts:3:\d+ EXTERNAL01 /);
    make('attr(native({ fails: false, requires: "nothing" }));', /^native\.ts:\d+:\d+ EXTERNAL02 /);
    make(`attr(${marker(quiet)}, { value: ${marker(lent)}, value: ${marker(lent)} });`, /^native\.ts:2:\d+ ATTR02 /);
    make("attr(native({ fails: false, surprise: true }));", /^native\.ts:2:\d+ ATTR03 /);
});

test("a class of a native file is made there, and its members are called on its object", () => {
    const rules = { ...quiet, fails: true };
    const call = marker(rules);
    const method = marker({ ...quiet, fails: true, receiver: lent });
    const output = compile(
        {
            "main.ts": `import { join } from "common:text";
            import { Box, open, Pair, Point, far } from "./native";
            export function pair(): int32 { return new Pair(7).sum() * 100 + new Pair("abc").sum() + Pair.of(1) + Pair.of("four"); }
            export function handle(): int32 { const box = new Box(3); const other = Box.of(4); box.grow(2); const same = box; return box.size() * 10 + other.size() + (same === box ? 100 : 0); }
            export function names(): string { const box = open("a"); if (box === null) return "none"; let list = box.names(["x", "y"]); list.push("z"); return list.join("+"); }
            export function point(): float64 { let point = new Point(1, 2); const copy = point; point.x = 5; return far(copy) * 100 + far(point) + point.sum(); }
            export function fails(): void { new Box(-1); }`,
            "native.ts": `import { attr, native } from "lang:attributes";
            import { Box as HostBox, Point as HostPoint, Pair as HostPair, open as hostOpen, far as hostFar } from "./provided.js";
            attr(native({ binds: HostBox, category: "handle", identity: true }), {
                constructor: ${call}, of: ${call}, size: ${method}, grow: ${method},
                names: [${method}, { more: ${marker(lent)} }]
            });
            export declare class Box implements Copy {
                constructor(size: int32); static of(size: int32): Box; size(): int32; grow(by: int32): void; names(more: Slice<string>): string[];
            }
            attr(native({ binds: HostPoint, category: "value" }), { constructor: ${call}, sum: ${method} });
            export declare class Point implements Copy { x: float64; readonly y: float64; constructor(x: float64, y: float64); sum(): float64; }
            attr(native({ binds: HostPair, category: "handle", identity: true }), {
                "constructor(int32)": ${call}, "constructor(string)": ${call},
                sum: ${method}, "of(int32)": ${call}, "of(string)": ${call}
            });
            export declare class Pair implements Copy {
                constructor(size: int32); constructor(text: string); sum(): int32;
                static of(size: int32): int32; static of(text: string): int32;
            }
            attr(${marker(rules, "hostOpen")});
            export declare function open(path: string): Box | null;
            attr(${marker(rules, "hostFar")}, { point: ${marker(lent)} });
            export declare function far(point: Point): float64;`,
            "provided.js": `export const error = new RangeError("too small");
            export class Box { static of(size) { return new Box(size); } #size; constructor(size) { if (size < 0) throw error; this.#size = size; } size() { return this.#size; } grow(by) { this.#size += by; }
                names({ data, start, count }) { return data.slice(start, start + count).reverse(); } }
            export class Pair { constructor(first) { this.total = typeof first === "string" ? first.length + 2 : first; } sum() { return this.total; } static of(value) { return typeof value === "string" ? value.length : value; } }
            export class Point { constructor(x, y) { this.x = x; this.y = y; } static sum({ x, y }) { return x + y; } }
            export const open = path => path === "" ? null : new Box(1), far = ({ x, y }) => x * y;`,
        },
        {
            dependencies: { "@tsonic/common": "*" },
            settings: { autoImport: ["lang:all"] },
            names: ["handle", "names", "point", "fails", "pair"],
        },
    );
    exercise(
        output,
        `import { error } from "./provided.js"; assert.equal(api.handle(), 154); assert.equal(api.names(), "y+x+z"); assert.equal(api.point(), 217); assert.equal(api.pair(), 710);
        assert.throws(api.fails, found => found.cause === error && found.message === error.message);`,
    );
    assert.deepEqual(new Set(output.manifest.bindings.map(row => row.specifier)), new Set(["../provided.js"]));
});

test("native class evidence and provider exports are checked independently", () => {
    const make = (type, reject, provider = "export class Box { constructor(x) {} size() {} }") =>
        compile(
            {
                "main.ts":
                    'import { Box } from "./native"; export function main(): void { const box = new Box(3); box.size(); }',
                "native.ts": `import { attr, native } from "lang:attributes";
import { Box as HostBox } from "./provided.js";
attr(${marker(type, "HostBox")}, { constructor: ${marker(quiet)}, size: ${marker({ ...quiet, receiver: lent })} });
export declare class Box implements Copy {
    constructor(size: int32);
    size(): int32;
}`,
                "provided.js": provider,
            },
            { reject, settings: { autoImport: ["lang:all"] } },
        );
    const box = { category: "handle", identity: true };
    make(box, /^native\.ts:2:10 LINK03 "Box"/, "export class Other {} export const size = 1;");
    make({ ...box, category: "object" }, /^native\.ts:3:\d+ ATTR03 /);
    make({ category: "owner" }, /^native\.ts:\d+:\d+ EXTERNAL02 /);
});

test("a method of a class of plain data is a static function of the file", () => {
    const make = (native, options) =>
        compile(
            {
                "main.ts":
                    'import { Point } from "./native"; export function run(): float64 { let point = new Point(1, 2); const copy = point; point.x = 5; return copy.times(10) + point.times(100); }',
                "native.ts": `import { attr, native } from "lang:attributes";
import { Point as HostPoint } from "./provided.js";
attr(native({ binds: HostPoint, category: "value" }), {
    constructor: [${marker(quiet)}, { x: ${marker(lent)}, y: ${marker(lent)} }],
    times: [${marker({ ...quiet, receiver: lent })}, { by: ${marker(lent)} }]
});
export declare class Point implements Copy {
    x: float64; y: float64; constructor(x: float64, y: float64);
    times(by: float64): float64;
}`,
                "provided.js": native,
            },
            { settings: { autoImport: ["lang:all"] }, ...options },
        );
    const invalid = {
        names: ["run"],
        reject: /^native\.ts:\d+:\d+ EXTERNAL02 /,
    };
    const ordinary = "times(by) { return this.x * by; }";
    const fixed = "static times(point, by) { return (point.x + point.y) * by; }";
    const body = "constructor(x, y) { this.x = x; this.y = y; }";
    make(`export class Point { ${body} }`, invalid);
    make(`export class Point { ${body} ${ordinary} }`, invalid);
    make(`export { Local as Point }; class Local { ${body} ${ordinary} }`, invalid);
    for (const native of [
        `export class Point { ${body} ${ordinary} ${fixed} }`,
        `class Point { ${ordinary} } class Local { ${body} ${fixed} } export { Local as Point };`,
    ]) {
        exercise(make(native, { names: ["run"] }), "assert.equal(api.run(), 730);");
    }
});

function nativeDeque(main, head, options = {}, files = {}) {
    // push retains its owned item. shift removes that item and lends nothing from the deque.
    // Declare this on both sides, even while T is still open.
    const receiver = { escapes: "no", writes: ["contents", "none"] };
    return compile(
        {
            ...files,
            "main.ts": `import { Deque, type Source } from "./deque";
            class Camera { readonly n: int32; constructor(n: int32) { this.n = n; } }
            class File { n: int32; constructor(n: int32) { this.n = n; } @drop close(this: mut<File>): void { this.n = 0; } }
            ${main}`,
            "deque.ts": `import { attr, native } from "lang:attributes";
            import { Deque as HostDeque } from "./provided.js";
            export interface Source<T> { next(this: mut<this>): origins<T | null, never>; }
            attr(native({ binds: HostDeque, category: "owner", release: "${options.release ?? "platform"}", types: [{ takes: "any", storage: "stored" }] }), {
                constructor: ${marker(quiet)},
                push: [${marker({ ...quiet, receiver })}, { item: native({ keeps: true }) }],
                next: ${marker({ ...quiet, receiver })},
                close: ${marker(quiet)}
            });
            export declare class Deque<${head.includes("Clone") ? "T extends Clone" : "T"}> implements ${head} {
                constructor();
                push(this: mut<Deque<T>>, item: owned<T>): void;
                next(this: mut<Deque<T>>): origins<T | null, never>;
                close(this: owned<Deque<T>>): uint32;
            }`,
            "provided.js":
                "export class Deque { #items = []; push(item) { this.#items.push(item); } next() { return this.#items.shift() ?? null; } close() { return this.#items.length; } }",
        },
        { settings: { autoImport: ["lang:all"] }, ...options },
    );
}

test("an owner of a native file holds values of the program, moves, and supplies an interface", () => {
    const views = `function first(source: mut<Source<Camera>>): int32 { const camera = source.next(); return camera === null ? 0 : camera.n; }
        export function run(): int32 {
            let deque = new Deque<Camera>();
            deque.push(new Camera(4));
            deque.push(new Camera(5));
            const camera = deque.next();
            let source: Source<Camera> = move(deque);
            return (camera === null ? 0 : camera.n) * 10 + first(source);
        }`;
    exercise(nativeDeque(views, "Source<T>", { names: ["run"] }), "assert.equal(api.run(), 45);");
    const finished =
        "export function run(): uint32 { let deque = new Deque<Camera>(); deque.push(new Camera(1)); return move(deque).close(); }";
    exercise(nativeDeque(finished, "Source<T>", { names: ["run"], release: "finish" }), "assert.equal(api.run(), 1);");
    const reject = /^deque\.ts:10:\d+ JS_PROVIDER Deque holds a value with a release in private native storage\n$/;
    nativeDeque(
        "export function main(): void { let deque = new Deque<File>(); deque.push(new File(1)); }",
        "Source<T>",
        {
            reject,
        },
    );
    nativeDeque(
        `
        import { attr, native } from "lang:attributes";
        import { items as hostItems } from "./items.js";
        attr(${marker(quiet, "hostItems")});
        declare function items(): Sequence<int32>;
        export function main(): void {
            let deque = new Deque<Sequence<int32>>();
            deque.push(items());
        }
    `,
        "Source<T>",
        { reject },
        {
            "items.js": `export function items() {
            const stream = (function* () { try { yield 1; } finally { throw new Error("close"); } })();
            stream.next();
            return stream;
        }`,
        },
    );
    nativeDeque("export function main(): void { let deque = new Deque<int32>(); deque.push(1); }", "Source<T>, Clone", {
        reject: /^deque\.ts:10:\d+ CAP02 .*must declare \[operators\.clone\]\./,
    });
});

test("a native owner cannot hide a value that still needs explicit finish", () => {
    // A constructor call would already fail the shared check on type arguments
    // given to a library. Select the closed owner without calling the library.
    nativeDeque(
        `class Work { constructor() {} @finish end(this: owned<Work>): void {} }
        export function run(deque: Deque<Work>): uint32 { return 1; }`,
        "Source<T>",
        {
            names: ["run"],
            release: "finish",
            reject: /^deque\.ts:10:\d+ JS_PROVIDER Deque holds a value that needs explicit finish in private native storage\n$/,
        },
    );
});

test("an explicit clone of a native owner makes an independent object", () => {
    const output = compile(
        {
            "main.ts": `import { Counter } from "./counter";
                export function run(): int32 {
                    let first = new Counter(7);
                    let second = first.clone();
                    const n = second.next();
                    return n * 10 + first.next();
                }`,
            "counter.ts": `import { attr, native } from "lang:attributes";
                import { operators } from "lang:arithmetic";
                import { Clone } from "lang:capabilities";
                import { Counter as HostCounter } from "./provided.js";
                attr(native({ binds: HostCounter, category: "owner", release: "platform" }), {
                    constructor: [${marker(quiet)}, { start: ${marker(lent)} }],
                    "clone()": ${marker({ ...quiet, receiver: lent })},
                    next: ${marker({ ...quiet, receiver: { ...lent, writes: ["contents", "none"] } })}
                });
                export declare class Counter implements Clone {
                    constructor(start: int32);
                    [operators.clone](this: Counter): Counter;
                    next(this: mut<Counter>): int32;
                }`,
            "provided.js": `export class Counter {
                #n;
                constructor(start) { this.#n = start; }
                clone() { return new Counter(this.#n); }
                next() { return ++this.#n; }
            }`,
        },
        { names: ["run"], settings: { autoImport: ["lang:all"] } },
    );
    exercise(output, "assert.equal(api.run(), 88);");
});

test("a native file can have a place of its own, with any characters in its path", () => {
    const files = moduleOf("numbers", [{ declaration: "seven(): int32" }], "", "./a b#%.js"),
        cwd = sandbox({
            ...files,
            "main.ts":
                'import { seven } from "./numbers"; export function main(): void { if (seven() !== 7) throw new Error("not seven"); }',
            "a b#%.js": "export const seven = () => 7;",
        });
    const { manifest } = compile({}, { cwd });
    assert.deepEqual(
        manifest.bindings.map(row => row.specifier),
        ["../a%20b%23%25.js"],
    );
    assert.equal(execute(cwd, 'await import("./out/start.mjs");').stdout, "");
});

test("a native file is loaded when the output is loaded, and works when a function is called", () => {
    const text = `
        import { init } from "./foreign.js";
        export function run(): void { init(); }
        export function plain(): int32 { return 42; }
    `;
    const output = foreign(text, ["run", "plain"], [{ declaration: "init(): void" }], {
        prepare: cwd => write(cwd, "child.mjs", 'export function init() { console.log("ready"); }'),
        native: 'export { init } from "./child.mjs";',
    });
    inert(output);
    const path = "./out/" + output.manifest.exports[0].module;
    const call = `const api = await import("${path}"); if (api.plain() !== 42) throw Error();`;
    assert.equal(execute(output.cwd, call).stdout, "");
    assert.equal(execute(output.cwd, call + "api.run();").stdout, "ready\n");
});

test("an awaited provider rejection snapshots its message only on delivery, including an unused result", () => {
    const output = foreign(
        `
        import { pending, turn } from "./foreign.js";
        export async function delivered(): Task<string> {
            const work = pending();
            await turn();
            try { return await move(work); } catch (error) { return error.message; }
        }
        export async function unused(): Task<void> { await pending(); }
    `,
        ["delivered", "unused"],
        [
            { declaration: "pending(): Task<string>", rules: { fails: true } },
            { declaration: "turn(): Task<void>", rules: { fails: true } },
        ],
        {
            native: `
        export const error = new TypeError("early");
        export const pending = () => Promise.reject(error);
        export async function turn() { await 0; error.message = "late"; }
    `,
        },
    );
    exercise(
        output,
        `
        import { error } from "./provided.js";
        assert.equal(await api.delivered(), "late");
        await assert.rejects(api.unused(), e => {
            error.message = "changed";
            return e.cause === error && e.message === "late";
        });
    `,
    );
});
