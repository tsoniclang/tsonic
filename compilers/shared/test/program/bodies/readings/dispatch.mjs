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

export function closureUses(api) {
    const fn = "const f = (n: int32): int32 => n + 1;";
    const bump = "let n: int32 = 0; let bump = (): void => { n += 1; }; bump(); bump(); return n;";
    for (const [code, names] of [
        [bump, ["bump"]],
        [fn + "return f(f(1));", ["f"]],
        [fn + "return 1;", []],
        [fn + "return f(1) + use(f);", []],
        [fn + "const alias = move(f); return alias(1);", []],
        [fn + "const g = (): int32 => f(1); return g();", ["g"]],
    ]) {
        const source = `
            function use(action: (n: int32) => int32): int32 { return action(1); }
            export function run(): int32 { ${code} }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const direct = body.bindings.filter(binding => binding.storage.directCallOnly);
        assert.deepEqual(
            direct.map(binding => binding.name),
            names,
            code,
        );
    }
}
