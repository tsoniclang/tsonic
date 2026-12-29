import assert from "node:assert/strict";
import { selection } from "./readings.mjs";

export function finalizerStorage(api) {
    for (const [exit, tail, expected] of [
        ["if (flag) { return move(a); }", "return new Job(1);", [false, true, false]],
        ["if (flag) { return move(a); } else { return move(a); }", "", [false, false, false]],
        ["if (flag) { return move(a); } else { return move(b); }", "", [false, true, true]],
        ["return move(b);", "", [false, false, false]],
    ]) {
        const source = `class Job {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop end(this: mut<Job>): void {}
        }
        export function run(flag: boolean, a: owned<Job>, b: owned<Job>): Job {
            try { ${exit} } finally { const x: int32 = 10; }
            ${tail}
        }`;
        const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        const flags = body.signature.parameters.map(id => api.textBinding(body, id.position).storage.conditional);
        assert.deepEqual(flags, expected, exit);
    }
}

function selectedRun(api, source) {
    return api.textBody(selection(api, { library: true, source }, "run"), "run", null);
}

export function protectedOffers(api) {
    const none = [false, false, false];
    const bodyOnly = [true, false, false];
    const handlerOnly = [false, true, false];
    const endOnly = [false, false, true];
    for (const [code, expected] of [
        [
            'try { try { yield 1; if (on) throw new Error("x"); } catch { yield 2; } } finally {}',
            [bodyOnly, [true, true, false]],
        ],
        [
            'try { if (on) throw new Error("x"); } catch { yield 2; } try {} finally { yield 4; }',
            [handlerOnly, endOnly],
        ],
        ['try { throw new Error("x"); } catch { try { yield 5; } finally {} } finally {}', [handlerOnly, bodyOnly]],
        ["try { if (false) yield 1; } finally {} yield 2;", [none]],
        ["try {} catch { yield 2; } yield 3;", [none]],
        ["try { yield* items(); } finally {}", [bodyOnly]],
        ["try { for (const x of items()) { if (on) yield x; } } finally {}", [bodyOnly]],
        ["try { for (const x of items()) {} } finally {} yield 3;", [none]],
    ]) {
        const body = selectedRun(
            api,
            `function* items(): Sequence<int32> { yield 1; }
            export function* run(on: owned<boolean>): Sequence<int32> { ${code} }`,
        );
        const flags = [];
        function visit(ref) {
            const kind = api.textStatement(body, ref).kind;
            const row = kind.value;
            if (api.variantStatement(kind) === "Protected") {
                flags.push([row.offers.body, row.offers.handler, row.offers.finalizer]);
                visit(row.body);
                if (row.handler) {
                    visit(row.handler.body);
                }
                if (row.finalizer) {
                    visit(row.finalizer);
                }
            } else if (api.variantStatement(kind) === "Sequence") {
                row.children.forEach(visit);
            }
        }
        visit(body.root);
        assert.deepEqual(flags, expected, code);
    }
}

export function terminalTransfers(api) {
    for (const code of [
        "function* run(): Sequence<int32> { try { yield bad(); } finally {} }",
        "function run(): int32 { return bad(); }",
        "function run(): int32 { try { return bad(); } finally { return 1; } }",
        "function run(): int32 { throw bad(); }",
        "async function run(): Task<void> { await bad(); }",
        "async function run(): Task<int32> { return await bad(); }",
    ]) {
        const body = selectedRun(api, 'function bad(): never { throw new Error("bad"); } export ' + code);
        const first = ref => api.textStatement(body, api.textStatement(body, ref).kind.value.children[0]);
        let row = first(body.root);
        if (api.variantStatement(row.kind) === "Protected") {
            assert.equal(row.kind.value.offers.body, false);
            row = first(row.kind.value.body);
        }
        assert.equal(api.variantStatement(row.kind), "Evaluate", code);
        const operand = api.textExpression(body, row.kind.value.value.expression);
        assert.equal(api.variantExpression(operand.kind), "Call", code);
        // A generator can suspend on its initial request, independently of this statement.
        const phases = row.events.map(event => api.phaseName(event.phase));
        assert.ok(phases.includes("Complete"), code);
        assert.deepEqual(
            phases.filter(phase => ["Leave", "Suspend", "Resume", "Close"].includes(phase)),
            [],
            code,
        );
    }
    const ordinary = selectedRun(api, "function end(): void {} export function run(): void { return end(); }");
    const root = api.textStatement(ordinary, ordinary.root).kind.value;
    assert.equal(api.variantStatement(api.textStatement(ordinary, root.children[0]).kind), "ReturnValue");
}
