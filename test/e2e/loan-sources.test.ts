import { test } from "node:test";
import { accepted, refused } from "../fixtures/marked.ts";

const core = 'import { type int32, type mut, type borrow, type owned, move } from "tsonic/core";\n';
const point = core + "class P { v: int32; constructor(v: int32) { this.v = v; } }\n";
const read = point + "function at(p: P): borrow<P> { return p; }\n";

test("a borrowed local needs an initializer", () => {
    refused(core + "function f(): void { ‹let a: mut<int32>;› }", "LOAN01");
    refused(core + "function f(): void { ‹let a: borrow<int32>;› }", "LOAN01");
});

test("a mutable borrow needs a place that can be changed", () => {
    accepted(point + "function f(p: mut<P>): void { let a: mut<int32> = p.v; a = 3; }");
    refused(core + "function f(): void { let a: mut<int32> = ‹1›; }", "LOAN01");
    refused(point + "function f(): void { let a: mut<P> = ‹new P(1)›; }", "LOAN01");
    refused(point + "function f(): void { const p = new P(1); let a: mut<int32> = ‹p.v›; }", "LOAN01");
    refused(point + "function f(p: P): void { let a: mut<int32> = ‹p.v›; }", "LOAN01");
    refused(point + "function f(p: P): void { let a: mut<int32> = ((‹p.v›)); }", "LOAN01");
    refused(point + "function f(p: mut<P>): void { const r: borrow<P> = p; let a: mut<int32> = ‹r.v›; }", "LOAN01");
    refused(point + "class H { p: P; constructor(p: owned<P>) { this.p = move(p); } }\n" +
        "function f(h: H): void { let a: mut<int32> = ‹h.p.v›; }", "LOAN01");
});

test("a borrowed result becomes a value only if its type is copied implicitly", () => {
    accepted(point + "function n(p: P): borrow<int32> { return p.v; }\n" +
        "function take(n: owned<int32>): void {}\n" +
        "function f(p: P): void { const a: int32 = n(p); take(n(p)); }");
    refused(read + "function f(p: P): P { return ‹at(p)›; }", "LOAN01");
    refused(read + "function take(p: owned<P>): void {}\nfunction f(p: P): void { take(‹at(p)›); }", "LOAN01");
    refused(point + "function n(p: mut<P>): mut<int32> { return p.v; }\n" +
        "function f(p: mut<P>): void { const a: int32 = ‹n(p)›; }", "LOAN01");
});
