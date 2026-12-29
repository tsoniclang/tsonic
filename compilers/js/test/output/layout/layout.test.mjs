import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { accepted, collect, prepared } from "../../../build/project.mjs";
import { target } from "../../../build/target.mjs";
import { run } from "../../support/source.mjs";

const pixel = `class Pixel {
    red: int32; blue: int32;
    constructor(red: int32) { this.red = red; this.blue = 0; }
}`;
const plain = "export function run(): void {}";

// The query runs inside the same compiler that checked the source. It reports
// the layout of each parameter of types(), which has no callers.
let client;
async function inspect(source, types, worker = false) {
    client ??= compileClient("test/output/layout/inspect.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
        hostRoots: ["src/index.ts"],
    });
    const api = await client;
    const inputs = types.map((type, i) => "p" + i + ": " + type).join(", ");
    const text = source + "\nexport function types(" + inputs + "): void {}";
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), named: null };
    const program = accepted(api, await collect(api, false, [root], {}));
    const choices = api.createChoices();
    api.selectName(choices, 0, "run");
    const request = prepared(api, program, choices);
    const layout = api.inspectLayout(request, worker);
    return types.map((_, i) => api.facts(request, layout, i));
}

test("a union needs a tag if two arms look the same", async () => {
    const untagged = ["int32 | null", "int32 | string", "int32 | int64", "Pixel | null", "Pixel | boolean | string"];
    const tagged = ["Pixel | Other", "int32 | float64", "Pixel | int32[4]", "Pixel | Other | null"];
    const arms = ["Pixel", "Other", "int32", "float64", "int32[4]", "null", "string"];
    const rows = await inspect(pixel + "class Other { red: int32; constructor(){ this.red = 1; } }" + plain, [
        ...untagged,
        ...tagged,
        ...arms,
    ]);
    assert.deepEqual(
        rows.slice(0, 9).map(row => row.tagged),
        [...untagged.map(() => false), ...tagged.map(() => true)],
    );
    const tags = rows.slice(9).map(row => row.tag);
    assert.equal(new Set(tags.slice(0, 5)).size, 5);
    assert.ok(tags.slice(0, 5).every(tag => tag > 0));
    assert.deepEqual(tags.slice(5), [0, 0]);
});

const parts = `
    class Line { from: Pixel; constructor(from: owned<Pixel>) { this.from = move(from); } }
    class Other { red: int32; constructor() { this.red = 1; } }
`;
const build = "export function run(): int32 { return new Pixel(1).red; }";
const construct = step => pixel.replace("this.blue = 0;", "this.blue = 0; " + step);

async function fixed(source) {
    const rows = await inspect(source + parts, ["Pixel", "Line", "Other"]);
    return rows.map(row => row.fixed);
}

test("a type is fixed if its objects are only written while they are built", async () => {
    assert.deepEqual(await fixed(pixel + build), [true, true, true]);
});

test("a type is fixed if its constructor writes a field after an early return", async () => {
    const source = construct("if (red > 0) return; this.red = 1;");
    assert.deepEqual(await fixed(source + build), [true, true, true]);
});

const changes = {
    "a write in a constructor that has copied the object":
        construct("const before = this.snapshot(); this.red = before.blue;")
            .replace("class Pixel", "class Pixel implements Clone")
            .replace("constructor(", "snapshot(): Pixel { return copy(this); } constructor(") + build,
    "a write in a constructor that has lent the object":
        construct("const v = this.see(); this.red = v;").replace(
            "constructor(",
            "see(): int32 { return this.blue; } constructor(",
        ) + build,
    "a write after the object is complete": pixel + "export function run(): void { let p = new Pixel(0); p.red = 5; }",
    "a write through a loan":
        pixel +
        `
        function change(p: mut<Pixel>): void { p.red = 5; }
        export function run(): void { let p = new Pixel(0); change(p); }`,
    "a loan of a field for change":
        pixel +
        `
        function change(n: mut<int32>): void { n = 5; }
        export function run(): void { let p = new Pixel(0); change(p.red); }`,
    "a comparison of identities":
        "@reference " +
        pixel +
        `
        export function run(): boolean { const a = new Pixel(0); const b = new Pixel(1); return a === b; }`,
    "an export that gets one": pixel + "export function run(p: Pixel): void {}",
    "an export that gets a function with one":
        pixel + "export function run(f: (p: Pixel) => void): void { f(new Pixel(2)); }",
    "an export that gets an interface in front of it": `
        interface Seen { look(): int32; }
        class Pixel implements Seen { red: int32; constructor(){ this.red = 1; } look(): int32 { return this.red; } }
        export function run(x: Seen, c: boolean): int32 { const p: Seen = new Pixel(); return c ? x.look() : p.look(); }`,
    "an export that gets an interface with a member that returns one":
        pixel +
        `
        interface Seen { get(): Pixel; }
        class Owner implements Seen { get(): Pixel { return new Pixel(1); } }
        export function run(x: Seen, c: boolean): int32 { const p: Seen = new Owner(); return c ? x.get().red : p.get().red; }`,
};
for (const [name, source] of Object.entries(changes)) {
    test("a type is not fixed after " + name, async () => {
        assert.deepEqual(await fixed(source), [false, false, true], "Pixel, its container and an unrelated class");
    });
}

const small = "class Small { readonly red: int32; constructor() { this.red = 1; } }";
for (const [name, type, readonly, expected] of [
    ["a class with readonly fields only", "Small", true, true],
    ["a union of such classes", "Small | null", true, true],
    ["a class with an array in a readonly field", "Small[2]", true, false],
    ["a class with a field that is not readonly", "Small", false, false],
    ["a class with a changeable value in a readonly field", "Pixel", true, false],
]) {
    test("outside code sees " + name, async () => {
        const source =
            pixel +
            small +
            `
        class Outer {
            ${readonly ? "readonly " : ""}from: ${type};
            readonly extra: Small;
            constructor(p: owned<${type}>) { this.from = move(p); this.extra = new Small(); }
        }
        export function run(x: Outer): void {}`;
        const rows = await inspect(source, ["Outer", "Small"]);
        assert.deepEqual(
            rows.map(row => row.fixed),
            [expected, true],
        );
    });
}

test("a write to the outer object leaves the inner type fixed", async () => {
    const source =
        pixel +
        `export function run(): void {
        let p = new Line(new Pixel(1)); p.from = new Pixel(2);
    }`;
    assert.deepEqual(await fixed(source), [true, false, true]);
});

test("a write into an object under construction changes the object inside it", async () => {
    const source =
        pixel +
        `
        class Line { from: Pixel; constructor() { this.from = new Pixel(1); this.from.red = 2; } }
        export function run(): int32 { return new Line().from.red; }`;
    const [inner] = await inspect(source, ["Pixel"]);
    assert.equal(inner.fixed, false);
});

const file = `class File {
    id: int32;
    constructor() { this.id = 1; }
    @drop close(this: mut<File>): void { this.id = 0; }
}`;
test("a release does something because of a hook, a resource or a part", async () => {
    const source =
        pixel +
        file +
        `
        class Pair { file: File; item: Pixel; constructor() { this.file = new File(); this.item = new Pixel(0); } }
        class Holder { job: Task<int32>; constructor(job: owned<Task<int32>>) { this.job = move(job); } }
        export function run(pair: owned<Pair>, holder: owned<Holder>, count: owned<Shared<Pixel>>): void {}`;
    const rows = await inspect(source, ["File", "Pair", "Task<int32>", "Holder", "Shared<Pixel>", "Pixel"]);
    assert.deepEqual(
        rows.map(row => row.releases),
        [true, true, true, true, true, false],
    );
    assert.deepEqual(
        rows.map(row => row.fails),
        [false, false, true, true, false, false],
    );
});

for (const owns of [true, false]) {
    test(`a function type ${owns ? "releases" : "does not release"} because of its closures`, async () => {
        const source =
            file +
            `
        type Action = () => int32;
        class Holder { f: Action; constructor(f: owned<Action>) { this.f = move(f); } }
        function read(item: File): int32 { return item.id; }
        export function run(): int32 {
            const item = new File();
            const action: Action = move((): int32 => ${owns ? "read(item)" : "item.id"});
            const holder = new Holder(move(action)); return holder.f();
        }`;
        const rows = await inspect(source, ["Action", "Holder"]);
        // P24 separates a possible callable end from the duty of the selected captures.
        assert.deepEqual(
            rows.map(row => row.releases),
            [true, true],
        );
        assert.deepEqual(
            rows.map(row => row.duty),
            [owns, owns],
        );
    });
}

// P3 uses base and key on every Change input, even if only one field is written.
const setter = "function set(x: mut<int32>): void { x = 7; }";
test("a loan that changes fields uses the address of the object", async () => {
    const { api, text } = await run(
        pixel +
            `
        function advance(p: mut<Pixel>): void { p.red += 1; }
        export function caller(n: int32): int32 { let p = new Pixel(n); advance(p); return p.red; }`,
    );
    assert.equal(api.caller(6), 7);
    assert.match(text, /advance\(\w+, 0\)/);
});

test("a loan has an address if the referent is replaced, also by a function further on", async () => {
    const { api, text } = await run(
        pixel +
            setter +
            `
        function pass(x: mut<int32>): void { set(x); }
        export function caller(): int32 { let p = new Pixel(1); pass(p.blue); return p.red * 10 + p.blue; }`,
    );
    assert.equal(api.caller(), 17);
    assert.match(text, /pass\(\w+, "blue"\)/);
    assert.doesNotMatch(text, /= \[new | = \[\w+\];/);
});

for (const [name, body, expected] of [
    ["two fields", "let p = new Pixel(2); set(p.red); set(p.blue); return p.red * 10 + p.blue;", 77],
    ["an element", "let row: int32[4] = [1,2,3,4]; set(row[n]); return row[1] * 10 + row[2];", 27],
    ["a field and a slot", "let p = new Pixel(2); let x: int32 = 0; set(p.red); set(x); return x * 10 + p.red;", 77],
]) {
    test("the key is passed for " + name, async () => {
        const { api, text } = await run(pixel + setter + "export function caller(n: uint32): int32 { " + body + " }");
        assert.equal(api.caller(2), expected);
        assert.match(text, /function set\([^,]+, [^)]+\)/);
    });
}

test("a slot is kept in an array if its address is passed on", async () => {
    const { api, text } = await run(
        setter +
            `
        export function caller(a: int32, b: int32): int32 {
            let x = a; let y = b; set(x); y += 1; return x * 10 + y;
        }`,
    );
    assert.equal(api.caller(0, 2), 73);
    assert.equal(text.match(/ = \[[^\n]*\];/g)?.length, 1);
    assert.match(text, /set\(\w+, 0\)/);
});

for (const change of [false, true]) {
    test(
        change
            ? "a closure that passes the address on needs an array"
            : "a closure assigns the variable of the function around it",
        async () => {
            const { api, text } = await run(
                setter +
                    `
        export function caller(n: int32): int32 {
            let x = n; { let act = (): void => { ${change ? "set(x);" : "x = 7;"} };
            act(); } return x;
        }`,
            );
            assert.equal(api.caller(1), 7);
            // Both borrow the whole variable for change. P3 gives the capture one shared cell.
            assert.equal(text.match(/ = \[[^\n]*\];/g)?.length, 1);
        },
    );
}

test("a captured loan that a named variable holds has an address", async () => {
    const { api } = await run(`export function caller(x: mut<int32>): void {
        let act = (): void => { x = 7; }; act();
    }`);
    const pair = { a: 2, b: 3 };
    api.caller(pair, "b");
    assert.deepEqual(pair, { a: 2, b: 7 });
});

test("all closures of one function type have the same convention", async () => {
    const { api } = await run(
        pixel +
            `
        type Edit = (p: mut<Pixel>) => void;
        function call(f: Edit, p: mut<Pixel>): void { f(p); }
        export function caller(change: boolean): int32 {
            let p = new Pixel(2);
            const fields: Edit = (x: mut<Pixel>): void => { x.red += 3; };
            const whole: Edit = (x: mut<Pixel>): void => { x = new Pixel(8); };
            if (change) call(fields, p); else call(whole, p);
            return p.red;
        }`,
    );
    assert.deepEqual([api.caller(true), api.caller(false)], [5, 8]);
});

test("all classes behind one interface member have the same convention", async () => {
    const { api } = await run(`
        interface Edit { act(n: mut<int32>): void; }
        class Keep implements Edit { act(n: mut<int32>): void {} }
        class SetNumber implements Edit { act(n: mut<int32>): void { n = 7; } }
        function call(edit: Edit, n: mut<int32>): void { edit.act(n); }
        export function caller(change: boolean): int32 {
            let x: int32 = 1;
            if (change) call(new SetNumber(), x); else call(new Keep(), x);
            return x;
        }`);
    assert.deepEqual([api.caller(false), api.caller(true)], [1, 7]);
});

test("an export passes the key even if all callers inside use the same one", async () => {
    const { api, project } = await run(
        pixel +
            "export " +
            setter +
            `
        export function caller(): int32 { let p = new Pixel(1); set(p.red); return p.red; }`,
    );
    const pair = { red: 2, blue: 3 };
    api.set(pair, "blue");
    assert.deepEqual(pair, { red: 2, blue: 7 });
    assert.equal(api.caller(), 7);
    assert.deepEqual(project.exports.find(e => e.name === "set").parameters, ["Location"]);
});

test("a loan in a field carries its address to the reader of the field", async () => {
    const { api } = await run(`
        class Cursor { at: mut<int32, n>; constructor(n: mut<int32>) { this.at = n; } }
        function use(cursor: mut<Cursor>): void { cursor.at = 7; }
        export function caller(n: int32): int32 {
            let x = n; { let cursor = new Cursor(x); use(cursor); } return x;
        }`);
    assert.equal(api.caller(1), 7);
});

const kinds =
    pixel +
    `
    type Action = () => void;
    class File { cell: Atomic<int32>; constructor(){ this.cell = new Atomic<int32>(0); } @drop end(this: mut<File>): void {} }
    class Deep { file: File; inner: Shared<Pixel>; constructor() { this.file = new File(); this.inner = new Shared<Pixel>(new Pixel(1)); } }
    class Holder { job: Task<int32>; constructor(job: owned<Task<int32>>) { this.job = move(job); } }
    class Looks { at: borrow<Pixel, p>; constructor(p: Pixel) { this.at = p; } }
    @reference class Node { n: int32; constructor(){ this.n = 0; } }
    interface View { look(): void; }
    class Deeper { node: Node; constructor(){ this.node = new Node(); } }
`;
const parameters = types => types.map((type, i) => "x" + i + ": " + type).join(", ");

test("a shared value is counted across threads if code outside can have it and a copy of it in another thread is the same", async () => {
    const across = [
        "int32",
        "string",
        "boolean",
        "Pixel",
        "Atomic<int32>",
        "File",
        "Mutex<int32>",
        "File[2]",
        "Shared<File>",
        "Weak<Pixel>",
        "Pixel | null",
        "Deep",
    ];
    const local = [
        "Action",
        "Task<int32>",
        "Holder",
        "Looks",
        "Node",
        "View",
        "Error",
        "Sequence<int32>",
        "Action[2]",
        "Shared<Holder>",
        "Looks | null",
        "Deeper",
    ];
    const types = [...across, ...local].map(type => "Shared<" + type + ">");
    for (const [worker, visible] of [
        [true, true],
        [false, true],
        [true, false],
    ]) {
        const source = kinds + "export function run(" + (visible ? parameters(types) : "") + "): void {}";
        const rows = await inspect(source, types, worker);
        for (const [i, row] of rows.entries()) {
            const way = worker && visible ? (i < across.length ? "across" : "local") : "simple";
            assert.equal(row.way, way, types[i]);
        }
    }
});

test("a mutex is in shared memory if code outside can have it and its value has a fixed size", async () => {
    const across = ["int32", "boolean", "Pixel", "Pixel | null", "Pixel[3]"];
    const local = ["string", "int32[]", "Node", "Action", "Shared<int32>", "Named"];
    const locks = [...across, ...local].map(type => "Mutex<" + type + ">");
    const visible = [...locks, "Shared<Held>", "Atomic<int32>"];
    const source =
        kinds +
        `
        class Held { inner: Mutex<string>; constructor() { this.inner = new Mutex<string>(""); } }
        class Named { name: string; constructor(){ this.name = ""; } }
        class Hidden { number: int32; constructor(){ this.number = 0; } }
        export function run(${parameters(visible)}): void {
            ${locks.map((_, i) => "{ using g = x" + i + ".lock(); }").join("\n")}
        }`;
    const rows = await inspect(source, [...visible, "Mutex<Hidden>", "Atomic<boolean>"], true);
    for (const [i, type] of locks.entries()) {
        const way = i < across.length ? "across" : "local";
        assert.deepEqual([rows[i].way, rows[i].guard], [way, way], type);
    }
    assert.deepEqual(
        rows.slice(locks.length).map(row => row.way),
        ["local", "across", "simple", "simple"],
    );
});

test("the sum of two fixed fields can exceed shared storage even when each fits", async () => {
    const locks = ["Mutex<One>", "Mutex<Both>"];
    const rows = await inspect(
        `
        type Block = int32[536870912];
        type One = { a: Block };
        type Both = { a: Block, b: Block };
        export function run(one: Mutex<One>, both: Mutex<Both>): void {}`,
        locks,
        true,
    );
    assert.deepEqual(
        rows.map(row => row.way),
        ["across", "local"],
    );
});

test("the height of a cached mutex payload includes the remaining outer path in either discovery order", async () => {
    const records = Array.from(
        { length: 128 },
        (_, i) => "type Cell" + (i + 1) + " = { next: " + (i === 0 ? "int32" : "Cell" + i) + " };",
    ).join("\n");
    const allowed = "Mutex<Cell127>",
        deep = "Mutex<Cell128>";
    for (const types of [
        [allowed, deep],
        [deep, allowed],
    ]) {
        const source = records + "\nexport function run(" + parameters(types) + "): void {}";
        const rows = await inspect(source, types, true);
        assert.deepEqual(
            rows.map(row => row.way),
            types.map(type => (type === allowed ? "across" : "local")),
        );
    }
});
