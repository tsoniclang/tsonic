import assert from "node:assert/strict";
import { test } from "node:test";

export function outsideSlots(client, assemble, typesOf, at) {
    test("an incoming interface supplies results only at reached calls", () => {
        for (const [result, call, enters] of [
            ["P[]", "", false],
            ["P[]", "r.get();", true],
            ["P[] | null", "r.get();", true],
            ["P[][]", "r.get();", true],
        ]) {
            const assembly = assemble(
                `class P {} interface R { get(): ${result}; }
    export function read(r: R): void { ${call} }`,
                { library: true },
            );
            const payload = at(typesOf(assembly.program), "P");
            assert.equal(
                client().cross(client().owners(assembly.program, client().selectedEntries(assembly, null)), payload),
                enters,
                result,
            );
            assert.equal(client().outsideGives(assembly.program, payload), enters, result);
        }
    });

    test("returning an incoming interface exposes its results without receiving them", () => {
        const assembly = assemble(
            `class P {} interface R { get(): P[]; }
    export function round(r: owned<R>): R { return move(r); }`,
            { library: true },
        );
        const payload = at(typesOf(assembly.program), "P");
        const selected = client().selectedEntries(assembly, null);
        assert.equal(client().cross(client().owners(assembly.program, selected), payload), true);
        assert.equal(client().outsideGives(assembly.program, payload), false);
    });

    test("an interface handed to the caller exposes all declared results without a local call", () => {
        const assembly = assemble(
            `class P {}
    class Parcel { readonly item: P; constructor(item: owned<P>) { this.item = move(item); } }
    interface R { get(): Parcel; }
    class Box implements R { get(): Parcel { return new Parcel(new P()); } }
    export function make(): R { return new Box(); }`,
            { library: true },
        );
        const payload = at(typesOf(assembly.program), "P");
        const selected = client().selectedEntries(assembly, null);
        assert.equal(client().cross(client().owners(assembly.program, selected), payload), true);
        assert.equal(client().outsideGives(assembly.program, payload), false);
    });

    test("the arguments of a slot travel back to the receiver's provider", () => {
        for (const mode of ["P[]", "mut<P[]>"]) {
            const assembly = assemble(
                `class P {} interface R { put(x: ${mode}): void; }
    export function pass(r: R): void { let x: P[] = [new P()]; r.put(x); }`,
                { library: true },
            );
            const payload = at(typesOf(assembly.program), "P");
            assert.equal(
                client().cross(client().owners(assembly.program, client().selectedEntries(assembly, null)), payload),
                true,
            );
            assert.equal(client().outsideGives(assembly.program, payload), mode.startsWith("mut"));
        }
    });

    test("a private interface and its implementation need no outside owners", () => {
        for (const prefix of ["", "export "]) {
            const assembly = assemble(
                `class P {} interface R { get(): P[]; }
    class S implements R { get(): P[] { return [new P()]; } }
    ${prefix}function make(): R { return new S(); }
    export function read(): void { make().get(); }`,
                { library: true },
            );
            assert.equal(
                client().cross(
                    client().owners(assembly.program, client().selectedEntries(assembly, null)),
                    at(typesOf(assembly.program), "P"),
                ),
                prefix !== "",
            );
        }
    });
}
