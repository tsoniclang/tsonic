import assert from "node:assert/strict";
import { selection } from "../readings.mjs";

export function callablePairs(api) {
    const source = `
        function use(f: () => int32): int32 { return f(); }
        function flag(f: () => boolean): boolean { return f(); }
        export function run(f: (() => int32) & Send): int32 { return use(f) + use(f); }
        export function other(f: (() => boolean) & Send): boolean { return flag(f); }
        export function ordinary(f: () => int32): int32 { return use(f); }
    `;
    for (const [root, target] of [
        ["run", "use"],
        ["other", "flag"],
        ["ordinary", "use"],
    ]) {
        const selected = selection(api, { library: true, source }, root);
        function parameter(name) {
            const body = api.textBody(selected, name, null);
            return api.textBinding(body, body.signature.parameters[0].position).type.position;
        }
        const expected = root === "ordinary" ? [] : [parameter(root), parameter(target)];
        assert.deepEqual(api.callablePairs(selected), expected, root);
        assert.deepEqual(api.interfacePairs(selected), [], root);
    }
}

export function interfacePairs(api) {
    const source = `
        interface Shape { area(): int32; }
        type Mobile = Shape & Send;
        export function erase(x: owned<Mobile>, a: boolean): Shape { if (a) return move(x); return move(x); }
        export function ordinary(x: owned<Shape>): Shape { return move(x); }
    `;
    for (const root of ["erase", "ordinary"]) {
        const selected = selection(api, { library: true, source }, root);
        const body = api.textBody(selected, root, null);
        const from = api.textBinding(body, body.signature.parameters[0].position).type.position;
        const to = body.signature.result.type.position;
        assert.equal(from === to, root === "ordinary");
        assert.deepEqual(api.interfacePairs(selected), root === "ordinary" ? [] : [from, to], root);
        assert.deepEqual(api.callablePairs(selected), [], root);
    }
}
