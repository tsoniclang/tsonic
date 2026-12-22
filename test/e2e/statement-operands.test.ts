import { test } from "node:test";
import { accepted, refused } from "../fixtures/marked.ts";

test("a generator star belongs to an ordinary named function only", () => {
    accepted('import { type int32 } from "tsonic/core"; import { type Sequence } from "tsonic/resources"; ' +
        "function* f(): Sequence<int32> { yield 1; }");
    refused("async function‹*› f(): void { yield 1; }", "SYN03");
    refused("export declare function‹*› f(): void;", "SYN03");
    refused("class A { static ‹*›f(): void {} }", "SYN03");
    refused("class A { ‹*›f(): void {} }", "SYN06");
    refused("class A { async ‹f›(): void {} }", "SYN03");
});

test("throw and yield need an expression on the same line", () => {
    for (const word of ["throw", "yield"]) {
        const star = word === "yield" ? "*" : "";
        refused("function" + star + " f(): void { " + word + "‹;› }", "SYN03");
        refused("function" + star + " f(): void { " + word + " ‹}›", "SYN03");
        refused("function" + star + " f(): void { " + word + "\n‹1›; }", "SYN03");
    }
});

test("yield is a statement and has no value", () => {
    refused("function* f(): void { const x = ‹yield› 1; }", "SYN06");
    refused("function* f(): void { (‹yield› 1); }", "SYN06");
});

test("a loop body without a block can be a call", () => {
    accepted("function work(): void {} function f(): void { for (;;) work(); }");
});
