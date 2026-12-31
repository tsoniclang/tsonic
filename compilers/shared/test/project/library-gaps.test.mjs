import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, expected = null) {
    const p = api.createProject(false);
    api.limitSource(p, 64, 1000000, 100000, 100);
    api.limitAnalysis(p, 256, 10000000, 5000);
    api.limitEvaluation(p, 1000000, 128, 8000000);
    api.addModule(p, "pkg", "case.ts", Buffer.from(text));
    api.addRoot(p, "pkg", "case.ts");
    const { issue, limit, diagnostics, assembly } = api.checkSource(p);
    const program = assembly?.program ?? null;
    const details = JSON.stringify([issue, limit, diagnostics.slice(0, 5)]);
    assert.equal(program !== null, expected === null, details);
    if (expected !== null) {
        assert.ok(
            diagnostics.some(d => d.code === expected),
            details,
        );
    }
    return diagnostics;
}

test("replace preserves the declared union of the old value after a test", () =>
    check(`
    import { comptime } from "lang:comptime";
    import { replace } from "lang:storage";
    function run(): int32 {
        let x: int32 | null = 4;
        if (x !== null) {
            const old = replace(x, null);
            if (x === null) return old ?? 0;
        }
        return 0;
    }
    function other(): int32 {
        let x: int32 | string = 4;
        if (is<int32>(x)) {
            const old = replace(x, "new");
            if (is<string>(x) && is<int32>(old)) return old * 10;
        }
        return 0;
    }
    function verify(): boolean {
        if (run() !== 4 || other() !== 40) throw new Error("wrong arm");
        return true;
    }
    export const right: boolean = comptime(verify());
`));

const bounds = `import { NonNull } from "lang:capabilities";
    function keep<T extends NonNull>(v: T): boolean { return true; }`;
const clone = `import { Clone } from "lang:capabilities";
    import { operators } from "lang:arithmetic";`;
const keys = 'import { typeid } from "lang:ast";';
const wait = `import { MustNotSuspend } from "lang:capabilities";
    import { drop } from "lang:classes";
    class C implements MustNotSuspend { @drop end(this: mut<C>): void {} }
    async function tick(): Task<void> {}`;

for (const [name, body, diagnostic] of [
    [
        "NonNull is forwarded and accepts a nullable field",
        bounds +
            `
        export function use<T extends NonNull>(a: T): boolean { return keep(a) && keep<{n:string|null}>({n:null}); }`,
    ],
    [
        "NonNull excludes an absent alternative",
        bounds +
            `
        export function use(a: string | null): boolean { return keep<string | null>(a); }`,
        "BOUND01",
    ],
    [
        "NonNull needs evidence on an open variable",
        bounds +
            `
        export function use<T>(a: T): boolean { return keep<T>(a); }`,
        "BOUND01",
    ],
    [
        "pending end survives a wait",
        wait +
            `
        export async function run(): Task<void> { const c = new C(); await tick(); }`,
        "SUSPEND03",
    ],
    [
        "finished owner may precede a wait",
        wait +
            `
        export async function run(): Task<void> { { const c = new C(); } await tick(); }`,
    ],
    [
        "ThreadBound rules out Send",
        `import { ThreadBound, Send } from "lang:capabilities";
        class Local implements ThreadBound {}
        function send<T extends Send>(x: T): void {}
        export function run(): void { send<Local>(new Local()); }`,
        "SEND01",
    ],
    [
        "typeid closes without a graph",
        keys +
            `type Alias = uint32;
        function key<T>(): uint32 { return typeid<T>(); }
        function verify(): boolean {
            if (key<Alias>() !== typeid<uint32>() || key<uint32>() === typeid<int32>()) throw new Error("type");
            return true;
        }
        export const checked = verify();`,
    ],
    ["typeid needs one type", keys + "export function key(): uint32 { return typeid(); }", "SIG03"],
    [
        "structural clone and its alias",
        `import { clone as duplicate } from "lang:ownership";
        export function run(x: string): string { return x.clone().duplicate(); }`,
    ],
    [
        "clone constructs a new owner with a drop",
        clone +
            `import { drop } from "lang:classes";
        class A implements Clone { [operators.clone](this: A): A { return new A(); } @drop end(this: mut<A>): void {} }
        export function run(x: A): A { return x.clone(); }`,
    ],
    [
        "clone hook can replace a noncloneable field",
        clone +
            `class B {}
        export class A implements Clone { b: B; constructor() { this.b = new B(); }
            [operators.clone](this: A): A { return new A(); } }`,
    ],
    [
        "structural proof still checks each field",
        clone +
            `class B {}
        export class A implements Clone { b: B; constructor() { this.b = new B(); } }`,
        "CAP03",
    ],
    [
        "scalar spelling includes supplementary characters",
        'function spell(c: char): string { return c + "-" + `${c}` + c; }' +
            'function verify(): boolean { if (spell(char("😀")) !== "😀-😀😀") throw new Error("scalar"); return true; } export const ok = verify();',
    ],
    [
        "scalar equality closes on each domain",
        `
        function same<K extends string | boolean | int32>(a: K, b: K): boolean { return a === b && !(a !== b); }
        function verify(): boolean {
            if (!same("a", "a") || same(false, true) || !same<int32>(7, 7)) throw new Error("key");
            return true;
        }
        export const checked = verify();`,
    ],
]) {
    test(name, () => check(body, diagnostic));
}

const projections = `import { operators } from "lang:arithmetic";
class G {
    n: uint32;
    calls: uint32;
    constructor() { this.n = 3; this.calls = 0; }
    [operators.deref](this: G): borrow<uint32, this> { return this.n; }
    [operators.derefMut](this: mut<G>): mut<uint32, this> { this.calls += 1; return this.n; }
    [operators.index](this: G, k: string): borrow<uint32, this> { return this.n; }
    [operators.indexMut](this: mut<G>, k: string): mut<uint32, this> { this.calls += 1; return this.n; }
}`;

test("replace prepares one mutable projection and preserves its receiver restrictions", () => {
    const inputs = 'import { replace } from "lang:storage";\n' + projections;
    check(
        inputs +
            `
        function run(): uint32 {
            let g = new G();
            const a = replace(g.value, 7);
            const b = replace(g["x"], 9);
            if (a !== 3 || b !== 7 || g.value !== 9 || g.calls !== 2) throw new Error("replace");
            return b;
        }
        export const result = run();`,
    );
    check(inputs + "export function read(g:G):uint32 { return replace(g.value, 1); }", "ACCESS01");
});

test("replace selects the changing receiver through a projected field", () =>
    check(`
    import { operators } from "lang:arithmetic";
    import { replace } from "lang:storage";
    class Cell {
        value: uint32 | null;
        constructor() { this.value = 3; }
    }
    class Guard {
        cell: Cell;
        constructor() { this.cell = new Cell(); }
        [operators.deref](this: Guard): borrow<Cell, this> { return this.cell; }
        [operators.derefMut](this: mut<Guard>): mut<Cell, this> { return this.cell; }
    }
    export function take(g: mut<Guard>): uint32 | null { return replace(g.value.value, null); }
`));

test("a projection calls one method for a compound update and one for a read", () =>
    check(
        projections +
            `
    export function next(g: mut<G>): uint32 { g.value += 1; return g.value; }
    function run(): uint32 {
        let g = new G();
        if (next(g) !== 4 || g.calls !== 1) throw new Error("deref");
        g["x"] += 2;
        if (g["x"] !== 6 || g.calls !== 2) throw new Error("index");
        (g.value) = 10;
        g["x"] = 11;
        if (g.value !== 11 || g.calls !== 4) throw new Error("write");
        return g.value;
    }
    export const result = run();`,
    ));

test("a written projection uses its receiver as its only loan source", () =>
    check(
        projections +
            `
    export function view(g: G): borrow<uint32, g> { return g.value; }
    export function element(g: mut<G>): uint32 { return g["x"]; }`,
    ));

test("a projection cannot supply a writable receiver from a read loan", () =>
    check(
        projections +
            `
    export function run(g: G): void { g.value = 1; }`,
        "ACCESS01",
    ));

test("a temporary can supply a projected value until the end of the expression", () => {
    for (const selection of [".value", '["x"]']) {
        const read = `new G()${selection}`;
        check(projections + `export function run(): uint32 { return ${read}; }`);
        check(
            projections +
                `function use(n: uint32): uint32 {return n;}
            export function run(): uint32 {return use(${read});}`,
        );
        check(projections + `export function run(): uint32 {const n: borrow<uint32> = ${read}; return n;}`, "LOAN01");
        check(projections + `export function run(g: G): borrow<uint32, g> {return ${read};}`, "ORIGIN02");
    }
});

test("a missing ordinary field is not sought through the referent", () =>
    check(
        projections +
            `
    export function run(g: G): uint32 { return g.missing; }`,
        "FIELD04",
    ));

test("mutable arguments project once, including generic and callable parameters", () =>
    check(
        projections +
            `
    function bump(n: mut<uint32>): void { n += 1; }
    function update<T>(n: mut<T>, x: owned<T>): void { n = move(x); }
    function use(f: (n: mut<uint32>) => void, g: mut<G>): void { f(g.value); }
    function run(): uint32 {
        let g = new G();
        bump(g.value);
        update(g["x"], uint32(8));
        use(bump, g);
        if (g.calls !== 3 || g.n !== 9) throw new Error("mut");
        return g.n;
    }
    export const result = run();`,
    ));

test("a read receiver cannot be a mutable subscript", () =>
    check(
        projections +
            `
    export function run(g: G): void { g["x"] = 1; }`,
        "ACCESS01",
    ));

test("a simple assignment evaluates the key and right side once before a failing indexMut", () =>
    check(
        projections.replace(
            "k: string): mut<uint32, this> {",
            'k: string): mut<uint32, this> { if (k === "bad") throw new Error("key");',
        ) +
            `
    function key(count: mut<uint32>): string { count += 1; return "bad"; }
    function rhs(count: mut<uint32>): uint32 { count = count * 10 + 2; return 4; }
    function run(): uint32 {
        let g = new G();
        let count: uint32 = 0;
        let caught = false;
        try { g[key(count)] = rhs(count); } catch (e) { caught = true; }
        if (!caught || count !== 12 || g.calls !== 0 || g.n !== 3) throw new Error("order");
        return count;
    }
    export const result = run();`,
    ));

const copies =
    clone +
    `
    class C implements Clone {
        n: int32;
        constructor(n: int32) { this.n = n; }
        [operators.clone](this: C): C {
            if (this.n === 0) throw new Error("zero");
            return new C(this.n + 1);
        }
    }
    class D implements Clone { v: C; constructor(n: int32) { this.v = new C(n); } }
    function duplicate<T extends Clone>(x: T): T { return x.clone(); }
    function grow<T extends Clone>(a: mut<T[]>, x: T): void { a.resize(2, x); }
`;

for (const [name, value, field] of [
    ["hook", "C", "n"],
    ["aggregate", "D", "v.n"],
]) {
    for (const generic of [false, true]) {
        test(`${name} copy and resize through ${generic ? "a type parameter" : "a concrete type"}`, () =>
            check(
                copies +
                    `
            function run(): boolean {
                const x = new ${value}(1);
                const y = ${generic ? `duplicate<${value}>(x)` : "x.clone()"};
                let a: ${value}[] = [];
                ${generic ? `grow<${value}>(a, y);` : "a.resize(2, y);"}
                if (x.${field} !== 1 || y.${field} !== 2 || a[0].${field} !== 3 || a[1].${field} !== 3) throw new Error("copy");
                return true;
            }
            export const result = run();`,
            ));
    }
}

test("resize skips the hook at equal length and propagates its failure on growth", () =>
    check(
        copies +
            `
    function run(): boolean {
        let a: D[] = [];
        const bad = new D(0);
        a.resize(0, bad);
        try { grow<D>(a, bad); } catch (e) { if (e.message === "zero") return true; }
        throw new Error("missing failure");
    }
    export const result = run();`,
    ));

test("a generic representation copy returns its operand", () =>
    check(
        copies +
            `
    function run(): boolean {
        if (duplicate<int32>(3) !== 3) throw new Error("copy");
        return true;
    }
    export const result = run();`,
    ));

test("a record and a nullable union copy only the stored components", () =>
    check(
        copies +
            `
    type Row = { a: C; b: int32 };
    function run(): boolean {
        const row: Row = { a: new C(8), b: 4 };
        const other = duplicate<Row>(row);
        const some = duplicate<C | null>(new C(6));
        const none = duplicate<C | null>(null);
        if (none !== null || some === null || some.n !== 7 || other.a.n !== 9 || other.b !== 4) throw new Error("copy");
        return true;
    }
    export const result = run();`,
    ));

test("an error copying a component reaches the caller of a generic copy", () =>
    check(
        copies +
            `
    function run(): boolean {
        const bad = new D(0);
        try { const copy = duplicate<D>(bad); } catch (e) { if (e.message === "zero") return true; }
        throw new Error("missing failure");
    }
    export const result = run();`,
    ));

test("published growth uses the same structural copy as a written call", () =>
    check(
        copies +
            `
    export function run(a: mut<D[]>, x: D): D {
        const y = duplicate<D>(x);
        a.resize(3, y);
        grow<D>(a, x);
        return y.clone();
    }`,
    ));

test("a public generic resize retains representation copies of integers", () =>
    check(
        copies +
            `
    export function run(a: mut<int32[]>): void { grow<int32>(a, 3); }`,
    ));

test("a module initializer clones the joined value of a choice", () =>
    check(`
    const s = "a";
    const r = (s ?? null).clone();
    function run(): string { return r ?? "b"; }
    function verify(): boolean { if (run() !== "a") throw new Error("choice"); return true; }
    export const result = verify();`));

test("a narrowed clone excludes the arm that owns a list", () =>
    check(`
    class Many { ids: int32[]; constructor() { this.ids = []; } }
    type Member = string | int32 | Many;
    function plain(m: Member): string | int32 { if (is<Many>(m)) return 0; return m.clone(); }
    function run(): boolean {
        const first = plain("word");
        const second = plain(4);
        if (!is<string>(first) || first !== "word" || !is<int32>(second) || second !== 4) throw new Error("view");
        return true;
    }
    export const result = run();`));

test("a clone hook runs on the selected arm of a choice", () =>
    check(
        copies +
            `
    function select(flag: boolean): C | null { return (flag ? new C(3) : null).clone(); }
    function run(): boolean {
        const value = select(true);
        if (value === null || value.n !== 4 || select(false) !== null) throw new Error("arm");
        return true;
    }
    export const result = run();`,
    ));

test("a generic destructor relocates the function value in the retained branch", () =>
    check(`
    import { drop } from "lang:classes";
    import { comptime } from "lang:comptime";
    class Log { n: int32; constructor() { this.n = 0; } }
    function add(log: mut<Log>, n: int32): void { log.n += n; }
    class Box<N extends comptime<int32>> {
        log: mut<Log>;
        constructor(log: mut<Log>) { this.log = log; }
        @drop end(this: mut<Box<N>>): void {
            if (comptime(N === 0)) { const write = add; write(this.log, 7); } else add(this.log, N);
        }
    }
    function run(): int32 {
        let log = new Log();
        { const u: Box<4> | null = new Box<4>(log); }
        { const v: Box<0> | null = new Box<0>(log); }
        return log.n;
    }
    function verify(): boolean { if (run() !== 11) throw new Error("call"); return true; }
    export const result = verify();`));

const carried =
    clone +
    `
    import { reference } from "lang:classes";
    class V implements Clone { x: borrow<int32, n>; constructor(n: int32) { this.x = n; } }
    @reference class Box { item: V; constructor(item: owned<V>) { this.item = move(item); } }
    function store(v: owned<V>): V { new Box(v.clone()); return move(v); }
`;

test("a structural clone returns the carried loan and can retain a module constant", () =>
    check(
        carried +
            `
    const n: int32 = 2;
    export function again(v: V): V { return v.clone(); }
    export function run(): int32 { const result = store(new V(n)); return result.x; }`,
    ));

test("a persistent clone puts the storage obligation on the caller", () => {
    const source =
        carried +
        `function via(v: owned<V>): V { return store(move(v)); }
        export function f(n: int32): void { via(new V(n)); }`;
    const [d] = check(source, "ORIGIN02");
    assert.equal(source.slice(d.site.start, d.site.end), "new V(n)");
});

test("conversion to a function value cannot hide the storage obligation", () => {
    const source = carried + `export function f(): void { const cb: (v: owned<V>) => V = store; }`;
    const [d] = check(source, "ORIGIN02");
    assert.equal(source.slice(d.site.start, d.site.end), "store");
});

test("overwriting the source leaves the clone tied to the first loan", () => {
    const source =
        clone +
        `
        class S implements Clone { x: borrow<string, n>; constructor(n: string) { this.x = n; } }
        function take(s: owned<string>): void {}
        export function run(): string {
            let a = \`a\${1}\`;
            let b = \`b\${2}\`;
            let s = new S(a);
            const t = s.clone();
            s = new S(b);
            take(move(a));
            return t.x;
        }`;
    const [d] = check(source, "LOAN02");
    assert.equal(source.slice(d.site.start, d.site.end), "t.x");
});

test("a projected method evaluates one key and only its selected receiver form", () =>
    check(`
    import { operators } from "lang:arithmetic";
    class Cell {
        n: int32;
        constructor() { this.n = 0; }
        put(this: mut<Cell>, n: int32): void { this.n = n; }
        read(this: Cell): int32 { return this.n; }
    }
    class Row {
        cell: Cell;
        items: int32[];
        constructor() { this.cell = new Cell(); this.items = []; }
    }
    class Rows {
        row: Row;
        changes: int32;
        constructor() { this.row = new Row(); this.changes = 0; }
        [operators.index](this: Rows, key: int32): borrow<Row, this> { return this.row; }
        [operators.indexMut](this: mut<Rows>, key: int32): mut<Row, this> { this.changes += 1; return this.row; }
    }
    function key(count: mut<int32>): int32 { count += 1; return 0; }
    function run(): int32 {
        let rows = new Rows();
        let count: int32 = 0;
        (rows[key(count)].cell).put(7);
        rows[key(count)].items.push(9);
        const n = rows[key(count)].cell.read();
        if (n !== 7 || count !== 3 || rows.changes !== 2 || rows.row.items[0] !== 9) throw new Error("receiver");
        return n;
    }
    export const result = run();
`));

const storedHandle = `
    import { Copy } from "lang:capabilities";
    import { attr, native } from "lang:attributes";
    attr(native({category:"handle", identity:true, types:[{takes:"any",storage:"stored"}]}));
    export declare class Handle<T> implements Copy {}
    class Ticket<T> implements Copy {
        readonly value: Handle<T>;
        constructor(value: Handle<T>) { this.value = value; }
    }
`;

test("a failing drop behind a copied handle gets DROP03 at the hook, never a template mismatch", () => {
    for (const hook of ["", "@drop end(this: mut<Owner<T>>): void {}"]) {
        const source = `import { drop } from "lang:classes";
            ${storedHandle}
            class Payload { @drop end(this: mut<Payload>): void { throw new Error("payload"); } }
            class Owner<T> {
                readonly ticket: Ticket<T>;
                constructor(ticket: Ticket<T>) { this.ticket = ticket; }
                copy(): Owner<T> { return new Owner<T>(this.ticket); }
                ${hook}
            }
            export function copy(owner: Owner<Payload>): Owner<Payload> { return owner.copy(); }
        `;
        check(source, "DROP03");
        check(source.replace('throw new Error("payload");', ""));
    }
});

test("suspension still sees the stored payload of a copied handle", () => {
    check(
        `import { MustNotSuspend } from "lang:capabilities";
        ${storedHandle}
        class Guard implements MustNotSuspend {}
        async function tick(): Task<void> {}
        export async function run(ticket: Ticket<Guard>): Task<Ticket<Guard>> {
            await tick();
            return ticket;
        }`,
        "SUSPEND03",
    );
});

test("replacing an empty generic block does not close any element", () => {
    const source = `
        import { Block, allocate } from "lang:storage";
        import { drop } from "lang:classes";
        class Element { @drop end(this: mut<Element>): void { throw new Error("element"); } }
        class Empty<T> {
            private block: Block<T>;
            constructor() { this.block = allocate<T>(0); }
            change(this: mut<Empty<T>>): void { this.block = allocate<T>(2); }
            run(this: mut<Empty<T>>): void { this.change(); }
        }
        export function run(): void { let empty = new Empty<Element>(); empty.run(); }
    `;
    check(source, "DROP03");
    check(source.replace('throw new Error("element");', ""));
});
