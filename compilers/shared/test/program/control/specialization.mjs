import assert from "node:assert/strict";
import { selection } from "../bodies/readings.mjs";

function assignment(api, source) {
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "f", null);
    const root = api.textStatement(body, body.root);
    const last = api.textStatement(body, root.kind.value.children.at(-1));
    const block =
        api.variantStatement(last.kind) === "Protected" ? api.textStatement(body, last.kind.value.finalizer) : root;
    const store = api.textStatement(body, block.kind.value.children.at(-1));
    assert.equal(api.variantStatement(store.kind), "Store");
    const { replace, install } = store.kind.value;
    const keys = [];
    for (const event of store.events) {
        for (const row of [event.outcomes.value].flat()) {
            if (row.replacement !== null) {
                assert.deepEqual(event.point, replace);
                keys.push(row.replacement);
            }
        }
    }
    assert.ok(keys.length > 0);
    for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
        for (const key of keys) {
            const work = plan.entries[key.position].install;
            assert.deepEqual(work.at, install);
            const root = work.destination.root;
            assert.equal(api.variantRoot(root), "BindingRef");
            assert.equal(api.textBinding(body, root.value.position).name, "y");
        }
    }
}

export function specializedStores(api) {
    // The conversion is an identity for int32, a proper injection for string.
    for (const actual of ["int32", "string"]) {
        for (const initial of ["", " = 0"]) {
            assignment(
                api,
                `
                function f<T>(): void { let y: T | int32${initial}; y = 1; }
                export function run(): void { f<${actual}>(); }
            `,
            );
        }
    }
    assignment(
        api,
        `
        function f<T>(x: int32 | null): void { let y: T | int32 | null = null; y = x; }
        export function run(x: int32 | null): void { f<int32>(x); }
    `,
    );
    assignment(
        api,
        `
        class Token { @drop end(this: mut<Token>): void {} }
        function next(): Token | null { return new Token(); }
        function f<T>(flag: boolean): void {
            let y: T | Token | null = next();
            try { if (flag) { return; } } finally { y = next(); }
        }
        export function run(flag: boolean): void { f<Token>(flag); }
    `,
    );
}
