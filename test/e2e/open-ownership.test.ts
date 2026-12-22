import { test } from "node:test";
import { accepted, refused } from "../fixtures/marked.ts";

const core = 'import { type int32, type mut, type owned, type typefn, type ImplicitlyCopyable } from "tsonic/core";\n';

test("a value of an open type may need finishing, also if its bound allows implicit copies", () => {
    refused(core + "function f<T>(x: owned<T>): void ‹{}›", "FINISH02");
    refused(core + "function f<T extends ImplicitlyCopyable>(x: owned<T>): void ‹{}›", "FINISH02");
    refused(core + "function f<F extends typefn<1>, T extends ImplicitlyCopyable>(x: owned<F<T>>): void ‹{}›", "FINISH02");
    refused(core + "function f<T extends ImplicitlyCopyable>(a: mut<T>, b: T): void { ‹a = b›; }", "FINISH02");
    accepted(core + "function f(a: mut<int32>, b: int32): void { a = b; }");
});
