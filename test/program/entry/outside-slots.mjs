import assert from "node:assert/strict";
import { test } from "node:test";

export function outsideSlots(client, compile, typesOf, at) {
    test("outside owners can use every slot but the program receives only reached results", () => {
        for (const [result, call, enters] of [["P[]", "", false], ["P[]", "r.get();", true],
            ["P[] | null", "r.get();", true], ["P[][]", "r.get();", true]]) {
            const program = compile(`class P {} interface R { get(): ${result}; }
    export function round(r: owned<R>): R { ${call} return move(r); }`, { library: true });
            const payload = at(typesOf(program), "P");
            assert.equal(client().cross(client().owners(program, client().selectedEntries(program, null)), payload), enters, result);
            assert.equal(client().outsideGives(program, payload), enters, result);
        }
    });

    test("an interface handed to the caller exposes all declared results without a local call", () => {
        const program = compile(`class P {} interface R { get(): Shared<P>; }
    class Box implements R { get(): Shared<P> { return new Shared<P>(new P()); } }
    export function make(): R { return new Box(); }`, { library: true });
        const payload = at(typesOf(program), "P");
        const selected = client().selectedEntries(program, null);
        assert.equal(client().cross(client().owners(program, selected), payload), true);
        assert.equal(client().outsideGives(program, payload), false);
    });

    test("the arguments of a slot travel back to the receiver's provider", () => {
        for (const mode of ["P[]", "mut<P[]>"]) {
            const program = compile(`class P {} interface R { put(x: ${mode}): void; }
    export function pass(r: R): void { let x: P[] = [new P()]; r.put(x); }`, { library: true });
            const payload = at(typesOf(program), "P");
            assert.equal(client().cross(client().owners(program, client().selectedEntries(program, null)), payload), true);
            assert.equal(client().outsideGives(program, payload), mode.startsWith("mut"));
        }
    });

    test("a private interface and its implementation need no outside owners", () => {
        for (const prefix of ["", "export "]) {
            const program = compile(`class P {} interface R { get(): P[]; }
    class S implements R { get(): P[] { return [new P()]; } }
    ${prefix}function make(): R { return new S(); }
    export function read(): void { make().get(); }`, { library: true });
            assert.equal(client().cross(client().owners(program, client().selectedEntries(program, null)), at(typesOf(program), "P")), prefix !== "");
        }
    });
}
