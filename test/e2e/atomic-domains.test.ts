import { test } from "node:test";
import { accepted, refused } from "../fixtures/marked.ts";

const resources = 'import { Atomic } from "tsonic/resources";\n';
const core = 'import { type int32, type float32, type ImplicitlyCopyable, copy } from "tsonic/core";\n';
const point = "class P { v: int32; constructor(v: int32) { this.v = v; } }\n";

test("an Atomic type holds a boolean or an integer", () => {
    accepted(resources + core + "function f(a: Atomic<boolean>, b: Atomic<int32>): void {}");
    refused(resources + "function f(a: Atomic<‹string›>): void {}", "RESOURCE01");
    refused(resources + core + "function f(a: Atomic<‹float32›>): void {}", "RESOURCE01");
    refused(resources + core + point + "function f(a: Atomic<‹P›>): void {}", "RESOURCE01");
    refused(resources + "function f<T>(a: Atomic<‹T›>): void {}", "RESOURCE01");
});

test("a constructed Atomic holds a boolean or an integer", () => {
    accepted(resources + "function f(): void { const a = new Atomic<boolean>(true); }");
    refused(resources + 'function f(): void { const a = new Atomic<‹string›>("x"); }', "RESOURCE01");
    refused(resources + core + point + "function f(): void { const a = new Atomic<‹P›>(new P(1)); }", "RESOURCE01");
    refused(resources + core + "function f<T extends ImplicitlyCopyable>(x: T): void " +
        "{ const a = new Atomic<‹T›>(copy(x)); }", "RESOURCE01");
});
