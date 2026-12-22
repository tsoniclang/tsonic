import { test } from "node:test";
import { accepted, refused } from "../fixtures/marked.ts";

const core = 'import { type int32, type mut, type owned, move } from "tsonic/core";\n';

test("a drop hook takes only a mutable receiver and returns nothing", () => {
    accepted(core + "class A { @drop a(this: mut<A>): void {} }");
    for (const method of ["a(): void {}", "a(this: owned<A>): void {}", "a(this: mut<A>): int32 { return 1; }",
        "a(this: mut<A>, n: int32): void {}", "a<T>(this: mut<A>): void {}"]) {
        refused(core + "class A { ‹@drop› " + method + " }", "DROP01");
    }
});

test("a finish method takes only its owned receiver and returns nothing", () => {
    for (const method of ["a(): void {}", "a(this: mut<A>): void {}", "a(this: owned<A>): int32 { return 1; }",
        "a(this: owned<A>, n: int32): void {}", "a<T>(this: owned<A>): void {}"]) {
        refused(core + "class A { ‹@finish› " + method + " }", "FINISH01");
    }
});

test("a class has one drop hook or any number of finish methods, and no hook on a reference class", () => {
    const drop = "a(this: mut<A>): void {}";
    const finish = "b(this: owned<A>): void {}";
    accepted(core + "class A { @finish " + finish + " @finish c(this: owned<A>): void {} }");
    refused(core + "class A { @drop " + drop + " ‹@drop› c(this: mut<A>): void {} }", "DROP01");
    refused(core + "class A { @drop " + drop + " ‹@finish› " + finish + " }", "FINISH01");
    refused(core + "class A { @finish " + finish + " ‹@drop› " + drop + " }", "DROP01");
    refused(core + "@reference class A { ‹@drop› " + drop + " }", "DROP01");
    refused(core + "@reference class A { ‹@finish› " + finish + " }", "FINISH01");
});

test("a drop hook cannot be called or taken as a value", () => {
    const type = core + "class A { @drop end(this: mut<A>): void {} ";
    refused(type + "early(this: mut<A>): void { this.‹end›(); } }", "DROP02");
    refused(type + "} function f(x: mut<A>): void { x.‹end›(); }", "DROP02");
    refused(type + "} function f(x: mut<A>): void { const g = x.‹end›; }", "DROP02");
});

test("a finish method cannot give its receiver away", () => {
    refused(core + "class Tx { @finish end(this: owned<Tx>): void { sink(move(‹this›)); } }\n" +
        "function sink(t: owned<Tx>): void { move(t).end(); }", "FINISH03");
    refused(core + "class Tx { @finish a(this: owned<Tx>): void { move(‹this›).b(); } " +
        "@finish b(this: owned<Tx>): void {} }", "FINISH03");
});

test("a finish method cannot replace its receiver through a helper", () => {
    const type = core + "class Tx { n: int32; constructor() { this.n = 0; } " +
        "@finish end(this: owned<Tx>): void { reset(this); } }\n";
    accepted(type + "function reset(t: mut<Tx>): void { t.n = 1; }");
    // The helper itself is wrong: the replaced value was never finished.
    refused(type + "function reset(t: mut<Tx>): void { ‹t = new Tx()›; }", "FINISH02");
    refused(type + "function reset(t: mut<Tx>): void { again(t); }\n" +
        "function again(t: mut<Tx>): void { ‹t = new Tx()›; }", "FINISH02");
});
