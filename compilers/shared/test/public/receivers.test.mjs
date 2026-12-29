import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let api;
before(async () => {
    api = await compileClient("test/public/receiver-rows.tsonic.ts", { roots: ["src/index.ts"] });
});

const tools = `export type Text = string;
export function isEmpty(this: string): boolean { return this === ""; }
export function byteCount(this: string): uint32 { return 7; }
export function characterCount(this: string): uint32 { return 3; }
export function compare(this: string, other: string): int32 { return this === other ? 0 : 1; }
export function find(this: string, code: int32): int32 { return code; }
export function shout(this: string): string { return this + "!"; }
export function shout(this: int32, by: int32): int32 { return this + by; }
export function shout(x: boolean): boolean { return x; }`;

function check(text, ambient = false) {
    const project = api.createProject(false);
    api.limitSource(project, 6, 100000, 10000, 20);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 100000, 128, 1000000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 50);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    api.addModule(project, "app", "main.ts", Buffer.from(text));
    api.addModule(project, "lib", "tools.ts", Buffer.from(tools));
    api.mapModule(project, "app", "tools", "lib", "tools.ts");
    if (ambient) {
        api.useAmbient(project, "app", "tools", "tsonic.json", 10, 15);
    }
    api.addRoot(project, "app", "main.ts");
    const result = api.checkSource(project);
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    return result;
}

function accepts(name, text, ambient = false) {
    test(name, () => {
        const result = check(text, ambient);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.module, d.site.start, d.site.end, d.reason]),
            [],
        );
        assert.ok(result.assembly?.program);
    });
}

// Mark the exact span of the primary finding in each refused source.
function refuses(name, code, marked) {
    test(name, () => {
        const [before, site, after] = marked.split("~");
        const result = check(before + site + after);
        const start = Buffer.byteLength(before);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.module, d.site.start, d.site.end]),
            [[code, "main.ts", start, start + Buffer.byteLength(site)]],
        );
        assert.equal(result.assembly, null);
    });
}

accepts(
    "imported text functions own the former property and method names",
    `
    import { byteCount, characterCount, isEmpty, compare, find } from "tools";
    export function run(x: string): boolean {
        return x.isEmpty() || x.byteCount() === x.characterCount() || x.compare("a") === x.find(7);
    }`,
);
refuses(
    "a text has no implicit isEmpty property",
    "FIELD04",
    "export function run(x: string): boolean { return x.~isEmpty~; }",
);

const alias = 'import { shout as callOut } from "tools";';
accepts(
    "an alias selects the receiver overload while a direct call keeps the ordinary overload",
    alias +
        `
    export function greet(x: string): string { return x.callOut(); }
    export function add(n: int32): int32 { return n.callOut(2); }
    export function plain(b: boolean): boolean { return callOut(b); }
    export function direct(x: string): string { return callOut(x); }`,
);
accepts(
    "a receiver can be supplied by a named automatic import",
    "export function greet(x: string): string { return x.shout(); }",
    true,
);
accepts(
    "a module receiver is captured as its first input inside an arrow",
    `
    function read(this: int32): int32 { const f = (): int32 => this; return f(); }
    export function run(x: int32): int32 { return x.read(); }`,
);
accepts(
    "receiver form and ordinary form return the same loan",
    `
    class Box { n: int32; constructor() { this.n = 0; } }
    function view(this: Box): borrow<int32, this> { return this.n; }
    export function first(b: Box): borrow<int32, b> { return b.view(); }
    export function second(b: Box): borrow<int32, b> { return view(b); }`,
);
accepts(
    "a mutable receiver takes the same place as the first argument",
    `
    class Box { n: int32; constructor() { this.n = 0; } }
    function set(this: mut<Box>, n: int32): void { this.n = n; }
    export function run(): int32 { let box = new Box(); box.set(5); set(box, 6); return box.n; }`,
);
accepts(
    "compile time evaluation observes one base evaluation before the written argument",
    `
    class State { n: int32; constructor() { this.n = 0; } }
    function step(state: mut<State>): int32 { state.n += 1; return state.n; }
    function pair(this: int32, other: int32): int32 { return this * 10 + other; }
    function ordered(): int32 {
        let state = new State();
        const result = step(state).pair(step(state));
        if (result !== 12 || state.n !== 2) throw new Error("order");
        return result;
    }
    export function run(): int32 { return comptime(ordered()); }`,
);
accepts(
    "a receiver may precede a rest input or a spread",
    `
    function start(this: int32, ...more: Slice<int32>): int32 { return this; }
    export function run(n: int32, list: int32[]): int32 { return n.start() + n.start(1, 2) + n.start(...list); }`,
);
accepts(
    "an instance method wins over an imported receiver of the same spelling",
    alias +
        `
    class Box { callOut(): int32 { return 1; } }
    export function run(b: Box): int32 { return b.callOut(); }`,
);

for (const [kind, prefix] of [
    ["unimported", ""],
    ["renamed", alias],
    ["type-only", 'import type { Text as shout } from "tools";'],
    ["namespace", 'import * as tools from "tools";'],
]) {
    refuses(
        kind + " functions supply no candidate under the original spelling",
        "FIELD04",
        prefix + "export function run(x: string): string { return x.~shout~(); }",
    );
}
refuses(
    "a local binding shadows the imported receiver",
    "FIELD04",
    alias + "export function run(x: string, callOut: int32): string { return x.~callOut~(); }",
);
refuses(
    "the receiver binding is no property",
    "FIELD04",
    alias + "export function run(x: string): void { const f = x.~callOut~; }",
);
refuses(
    "the class wins even with a different argument count",
    "CALL02",
    `
    class Box { read(n: int32): int32 { return n; } }
    function read(this: Box): int32 { return 1; }
    export function run(b: Box): int32 { return ~b.read()~; }`,
);
refuses(
    "a private member also takes precedence",
    "FIELD02",
    `
    class Box { private read(): int32 { return 0; } }
    function read(this: Box): int32 { return 1; }
    export function run(b: Box): int32 { return b.~read~(); }`,
);
refuses(
    "a read place cannot be passed to a mutable receiver",
    "ACCESS01",
    `
    class Box {}
    function change(this: mut<Box>): void {}
    export function run(b: Box): void { ~b~.change(); }`,
);

test("receiver and named calls lower to the same declaration, input types and modes", () => {
    const result = check(`class Box { n: int32; constructor() { this.n = 0; } }
        function put(this: mut<Box>, source: Box): void { this.n = source.n; }
        export function run(dst: mut<Box>, src: Box): void { dst.put(src); put(dst, src); }`);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
    assert.equal(api.equalCallRows(result.assembly?.program), true);
});

const cell = `class Cell<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    get<U extends Copy>(this: Cell<U>): U { return this.item; }
    size(): int32 { return 1; }
}`;
accepts(
    "restricted receiver fixes a method variable from the owner",
    cell +
        `
    export function run(c: Cell<int32>): int32 { return c.get() + c.get<int32>(); }`,
);
accepts(
    "a module function can restrict the same generic receiver",
    cell +
        `
    function itemCopy<U extends Copy>(this: Cell<U>): U { return this.item; }
    export function run(c: Cell<int32>): int32 { return c.itemCopy(); }`,
);
accepts(
    "receiver bounds do not restrict construction or unrelated methods",
    cell +
        `
    class Ticket {}
    export function run(): int32 { const c = new Cell<Ticket>(new Ticket()); return c.size(); }`,
);
refuses(
    "explicit method arguments must equal the owner argument",
    "BOUND01",
    cell +
        `
    export function run(c: Cell<int32>): int32 { return c.get<~uint32~>(); }`,
);
refuses(
    "only the use of a restricted method must prove the bound",
    "BOUND01",
    cell +
        `
    class Ticket {}
    export function run(c: Cell<Ticket>): void { const t = ~c.get()~; }`,
);
refuses(
    "a restriction cannot change the outer class",
    "SIG07",
    `
    class Other<T> {}
    class Cell<T> { read<U>(~this: Other<U>~): void {} }
    export function run(): void {}`,
);

const root = "export function run(): void {}";
const row = `class Row {
    n: int32;
    constructor() { this.n = 3; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> { return this.n; }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> { return this.n; }
    [operators.deref](this: Row): borrow<int32, this> { return this.n; }
    [operators.derefMut](this: mut<Row>): mut<int32, this> { return this.n; }
}`;
accepts("read and write projections have matching keys and referents", row + root);
accepts(
    "the canonical operator table can have an alias",
    `
    import { operators as ops } from "lang:arithmetic";
    class Ticket implements Clone {
        n: uint32;
        constructor(n: uint32) { this.n = n; }
        [ops.clone](this: Ticket): Ticket { return new Ticket(this.n); }
        clone(): uint32 { return this.n; }
    }
    export function run(t: Ticket): uint32 { return t.clone(); }`,
);
accepts(
    "iteration supplies an owned cursor and next advances it",
    `
    class Cursor {
        n: borrow<int32, n>;
        constructor(n: int32) { this.n = n; }
        [operators.next](this: mut<Cursor>): int32 | null { return this.n; }
    }
    class Source {
        n: int32;
        constructor() { this.n = 3; }
        [operators.iterate](this: Source): origins<Cursor, this> { return new Cursor(this.n); }
    }` + root,
);
refuses(
    "a computed key introduces no method of the same spelling",
    "FIELD04",
    row + "export function run(r: Row): void { r.~index~(0); }",
);
refuses(
    "a shadow table cannot declare a projection",
    "OP01",
    "class operators {} class Row { [~operators~.deref](this: Row): void {} }" + root,
);
refuses(
    "only a read key can anchor a write key",
    "OP02",
    `
    class Row { n: int32; constructor() { this.n = 0; }
        [operators.~indexMut~](this: mut<Row>, i: uint32): mut<int32, this> { return this.n; } }` + root,
);
refuses(
    "the exclusive key must match the read key type",
    "OP02",
    row.replace("indexMut", "~indexMut~").replace("mut<Row>, i: uint32", "mut<Row>, i: int32") + root,
);
refuses(
    "the explicit value projection reserves the member",
    "OP02",
    row.replace("n: int32;", "n: int32; ~value~(): int32 { return this.n; }") + root,
);
refuses(
    "a projection cannot return an owned value",
    "OP02",
    `
    class Row { [operators.~index~](this: Row, i: int32): int32 { return 1; } }` + root,
);
refuses(
    "the clone hook cannot be static",
    "OP02",
    `
    class Ticket implements Clone { static [operators.~clone~](): Ticket { return new Ticket(); } }` + root,
);
refuses(
    "a clone hook cannot be private",
    "OP02",
    `
    class Ticket implements Clone { private [operators.~clone~](this: Ticket): Ticket { return new Ticket(); } }` +
        root,
);
refuses(
    "a cursor must return a nullable value",
    "OP02",
    `
    class Cursor { [operators.~next~](this: mut<Cursor>): int32 { return 0; } }` + root,
);

for (const [key, access, extra, returns] of [
    ["clone", "Row", "", "Row"],
    ["index", "Row", ", i: uint32", "borrow<int32, this>"],
    ["indexMut", "mut<Row>", ", i: uint32", "mut<int32, this>"],
    ["deref", "Row", "", "borrow<int32, this>"],
    ["derefMut", "mut<Row>", "", "mut<int32, this>"],
    ["iterate", "Row", "", "origins<Cursor, this>"],
    ["next", "mut<Row>", "", "int32 | null"],
]) {
    const wrong = access === "Row" ? "mut<Row>" : "Row";
    const head = key === "clone" ? "class Row implements Clone" : "class Row";
    const partner =
        key === "indexMut" || key === "derefMut"
            ? `[operators.${key.slice(0, -3)}](this: Row${extra}): borrow<int32, this> { return this.n; }`
            : "";
    const cursor = "class Cursor { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }";
    const decl = (input, result, name = `~${key}~`) => `${cursor} ${head} {
        n: int32; constructor() { this.n = 0; }
        ${partner}
        [operators.${name}](this: ${input}): ${result} { throw new Error("unused"); }
    }${root}`;
    // A mutable result cannot name a read receiver as its origin. Origin checking precedes hook matching.
    if (partner) {
        refuses(
            key + " refuses a read source for an exclusive result",
            "ORIGIN01",
            decl(wrong + extra, "mut<int32, ~this~>", key),
        );
    } else {
        refuses(key + " refuses the wrong receiver mode", "OP02", decl(wrong + extra, returns));
    }
    refuses(key + " refuses an extra input", "OP02", decl(access + extra + ", x: int32", returns));
}
refuses(
    "the read projection cannot be optional",
    "OP02",
    `
    class Row { [operators.~index~](this: Row, i: uint32): borrow<int32 | null, this> { return null; } }` + root,
);
refuses(
    "the write partner must have the same element type",
    "OP02",
    `
    class Row {
        n: int32; other: uint32;
        constructor() { this.n = 1; this.other = 1; }
        [operators.deref](this: Row): borrow<int32, this> { return this.n; }
        [operators.~derefMut~](this: mut<Row>): mut<uint32, this> { return this.other; }
    }` + root,
);
