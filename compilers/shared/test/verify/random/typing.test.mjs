import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

const client = compileClient("test/verify/random/typing.tsonic.ts");

const imports = `
import { Clone } from "lang:capabilities";
import { reference, drop, finish } from "lang:classes";`;

async function check(source, expected, site = "") {
    const start = site ? source.lastIndexOf(site) : 0;
    assert.ok(start >= 0);
    const result = (await client).diagnosis(Buffer.from(source + imports), start, start + site.length);
    assert.equal(result, expected, source);
}

test("a failing call can end a temporary list before the normal loop exit in a template", async () => {
    await check(
        `
class Entry<T> {
    call: (value: T) => void;
    constructor(f: owned<(value: T) => void>) { this.call = move(f); }
}
function make<T>(): Entry<T>[] { return []; }
function loop<T>(v: T): void {
    for (const entry of make<T>()) entry.call(v);
}
export function run(): void { loop<boolean>(true); }
`,
        "ok",
    );
});

const variants = `
type A = { a: int32, v: int32 | null };
type B = { b: int32, v: int32 | null };
function reset(x: mut<A | B>): void { x = { a: 0, v: null }; }
`;

test("reset replaces the whole union even after its two arms rejoin", async () => {
    for (const prior of ["", "if (is<A>(x)) {}"]) {
        const body =
            variants +
            `export function f(x: mut<A | B>): int32 {
            ${prior}
            if (x.v === null) return 0;
            reset(x);
            return x.v;
        }`;
        await check(body, "BODY02", "x.v");
        await check(body.replace("reset(x);", ""), "ok");
    }
});

test("a mutable call on a sibling preserves the narrowing", async () => {
    const body = `type Pair = { n: int32, v: int32 | null };
        function touch(n: mut<int32>): void { n = 1; }
        export function f(x: mut<Pair>): int32 {
            if (x.v === null) return 0;
            touch(x.n);
            return x.v;
        }`;
    await check(body, "ok");
    await check(body.replace("touch(x.n);", "x.v = null;"), "BODY02", "x.v");
});

test("the forbidden claim and the explicit copy point at different tokens", async () => {
    const run = "export function f(x: File): File { return x.clone(); }";
    await check("@reference class File implements Clone {} " + run, "CAP02", "Clone");
    await check("@reference class File {} " + run, "CAP04", "x");
    await check("class File implements Clone {} " + run, "ok");
});

test("the only fallthrough can be a catch reached while releasing a local", async () => {
    const hook = "@drop close(this: mut<Handle>): void {}";
    const source = `class Handle { ${hook} }
        export function f(x: owned<Handle>): int32 {
            try { const held = move(x); return 1; } catch {} finally {}
        }`;
    await check(source, "BODY01", "}");
    await check(source.replace(hook, ""), "ok");
    await check(source.replace("catch {}", "catch {return 2;}"), "ok");
    await check(source.replace("finally {}", "finally {return 2;}"), "FINALLY01", "return 2;");
});

test("a changed capture invalidates its projection alone", async () => {
    const source = `type Pair = { n: int32, v: int32 | null };
        export function f(x: mut<Pair>): int32 {
            if (x.v === null) return 0;
            let change = (): void => { x.n = 1; };
            change();
            return x.v;
        }`;
    await check(source, "ok");
    await check(source.replace("x.n = 1", "x.v = null"), "BODY02", "x.v");
});

test("a sibling write on the right of a conjunction preserves the empty arm", async () => {
    await check(
        `class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
        class Holder {
            tx: Tx | null;
            n: int32;
            constructor(c: boolean) { this.n = 0; this.tx = c ? new Tx() : null; }
            @finish end(this: owned<Holder>): void { if (this.tx !== null) move(this.tx).end(); }
        }
        function touch(n: mut<int32>): boolean { n = 1; return true; }
        export function run(c: boolean): void {
            let o = new Holder(c);
            if (o.tx === null && touch(o.n)) o.tx = new Tx();
            move(o).end();
        }`,
        "ok",
    );
});

async function layout(source, kind) {
    assert.equal((await client).inspectLayout(Buffer.from(source), kind), "ok", source);
}

test("a recursive layout records a closed owner once and publishes its field order", async () => {
    await layout(
        `class Link {
        next: Link[];
        readonly number: int32;
        constructor() { this.next = []; this.number = 0; }
    }
    export function f(x: Link): void {}`,
        0,
    );
});

test("interface methods keep declaration order and use the applied receiver in slot zero", async () => {
    await layout(
        `interface Cell<T> { last(): T; first(): T; }
        export function f(x: Cell<int32>): void {}`,
        1,
    );
});

test("each borrowed field of a constructor names its own declared source", async () => {
    await layout(
        `class Pair {
        right: borrow<int32, b>;
        left: borrow<int32, a>;
        constructor(a: int32, b: int32) { this.right = b; this.left = a; }
    }
    export function f(x: Pair): void {}`,
        2,
    );
});

test("published layouts cover signature-only types, deliveries and nested ends", async () => {
    const api = await compileClient("src/index.ts", { roots: ["test/verify/random/typing.tsonic.ts"] });
    function checkProgram(text, inspect) {
        const project = api.createProject(false);
        api.limitSource(project, 10, 10000, 10000, 100);
        api.limitAnalysis(project, 512, 500000000, 100000);
        api.limitEvaluation(project, 10000000, 256, 33554432);
        api.addModule(project, "app", "entry", Buffer.from(text + imports));
        api.nameModule(project, "entry.ts", "entry.ts", "entry.ts");
        api.addRoot(project, "app", "entry");
        const result = api.checkSource(project);
        assert.deepEqual(
            result.diagnostics.map(d => d.code + "@" + d.site.start),
            [],
            text,
        );
        assert.ok(result.assembly?.program, JSON.stringify(result.issue ?? result.limit));
        assert.equal(inspect(result.assembly?.program), "ok", text);
    }
    checkProgram(
        `interface Length { size(): uint32; }
        class Bag implements Length { size(): uint32 { return 1; } }
        export function size(source: Bag): uint32 { return 1; }
        export function run(source: Bag): uint32 {
            const seen: borrow<Length> = source;
            return seen.size();
        }`,
        api.explicitReceiver,
    );
    checkProgram(
        `function one<T>(): int32 { return 1; }
        export function run(): int32 { return one<{ a:int32, b:string }>(); }`,
        api.demandEvidence,
    );
    checkProgram(
        `class View {
            a: mut<int32, a>;
            b: mut<int32, b>;
            constructor(a: mut<int32>, b: mut<int32>) { this.a = a; this.b = b; }
        }
        class Source {
            x: int32;
            y: int32;
            constructor() { this.x = 0; this.y = 1; }
            view(this: mut<Source>): origins<View, this> { return new View(this.x, this.y); }
        }
        function change(v: mut<View>): void { v.a = 2; v.b = 3; }
        export function run(s: mut<Source>): void { let v = s.view(); change(v); }`,
        api.demandEvidence,
    );
    checkProgram(
        `class Token {}
        class Tag<T> {}
        interface Cell<T> { get(): T; }
        export function f(x: Tag<Token>, y: Cell<Token>): void {}`,
        api.signatureOnly,
    );
    checkProgram(
        `interface Cell<T> { last(): T; first(): T; }
        class Box<T> implements Cell<T[]> {
            constructor() {}
            first(): T[] { return []; }
            last(): T[] { return []; }
        }
        export function f(): Cell<int32[]> { return new Box<int32>(); }`,
        api.publishedDelivery,
    );
    checkProgram(
        `class Handle<T> { @drop close(this: mut<Handle<T>>): void {} }
        class Pair { a: Handle<int32>; n: int32; b: Handle<string>;
            constructor(a: owned<Handle<int32>>, b: owned<Handle<string>>) {
                this.a = move(a); this.n = 0; this.b = move(b);
            }
        }
        export function f(x: Pair): void {}`,
        api.nestedEnds,
    );
});
