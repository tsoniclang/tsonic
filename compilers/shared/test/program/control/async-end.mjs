import assert from "node:assert/strict";
import { frameSource, withCaseDriver } from "../entry/executor.mjs";
import { selection } from "../bodies/readings.mjs";
import { followCleanup } from "../bodies/execution/selected/cleanup.mjs";

const producer = `
    async function* values(): AsyncSequence<int32> { yield 1; }
    async function tick(): Task<void> {}
    function consume(it: owned<AsyncSequence<int32>>): void {}
`;

function bodyOf(api, declaration) {
    const selected = selection(
        withCaseDriver(api, frameSource),
        { library: true, source: producer + declaration },
        "run",
    );
    return api.textBody(selected, "run", null);
}

function permissions(api, body, plan) {
    const ends = [];
    for (const region of plan.regions) {
        if (region && api.variantRegion(region.form) === "Ordered") {
            ends.push(...region.form.value.ends.map(row => row.work));
        }
    }
    for (const general of plan.generals) {
        for (const step of general.steps) {
            if (api.variantStep(step) === "Action") {
                ends.push(step.value.work);
            }
        }
    }
    const result = [];
    for (const work of ends) {
        if (api.variantWork(work) !== "EndValue") {
            continue;
        }
        const end = work.value;
        const binding = api.textBinding(body, end.value.root.value.position);
        if (binding.name === "it" && !end.storageOnly) {
            result.push(end.mayWait);
        } else {
            assert.equal(end.mayWait, false);
        }
    }
    return result;
}

export function endPermissions(api) {
    for (const [declaration, expected] of [
        ["export function run(): void { const it = values(); }", [false]],
        ["export async function run(): Task<void> { const it = values(); }", [true]],
        ['export async function run(): Task<void> { const it = values(); throw new Error("e"); }', [true]],
        ["export async function run(): Task<void> { let it = values(); it = values(); }", [true, true]],
        ["export async function run(): Task<void> { const it = values(); await tick(); }", [false, true]],
        [
            "export async function run(take: owned<boolean>): Task<void> { const it = values(); if (take) { consume(move(it)); } await tick(); }",
            [false, true],
        ],
        ["export async function* run(): AsyncSequence<int32> { const it = values(); yield 1; }", [false, true]],
        [
            "export async function run(): Task<void> { try { await tick(); } finally { const it = values(); } }",
            [false, true],
        ],
    ]) {
        const body = bodyOf(api, declaration);
        const suspends = declaration.includes("await") || declaration.includes("yield");
        assert.equal(body.canSuspend, suspends, declaration);
        for (const plan of [api.textFullCleanup(body), api.textCleanup(body)]) {
            const actual = permissions(api, body, plan);
            if (suspends) {
                assert.deepEqual([...new Set(actual)].sort(), expected, declaration);
            } else {
                assert.deepEqual(actual, expected, declaration);
            }
        }
    }
}

export function closePermission(api) {
    const body = bodyOf(api, `export async function run(): Task<void> { const it = values(); await tick(); }`);
    const plan = api.textCleanup(body);
    const wait = body.rows.expressions.find(row => api.variantExpression(row.kind) === "Wait");
    const at = wait.kind.value.waiting.point;
    const closed = api.eventAt(wait.events[at.phase], 0).closed;
    assert.equal(api.variantOutcome(closed), "Path");
    const root = api.textStatement(body, body.root);
    const paths = api.eventAt(root.events[root.kind.value.fallthrough.phase], 0);
    for (const [path, expected] of [
        [closed, false],
        [paths.completed ?? paths.left, true],
    ]) {
        assert.equal(api.variantOutcome(path), "Path");
        const ends = [];
        followCleanup(api, plan, path.value.transfer.entry, null, {
            end(work) {
                const binding = api.textBinding(body, work.value.root.value.position);
                if (binding.name === "it") {
                    ends.push(work.mayWait);
                }
                return null;
            },
        });
        assert.deepEqual(ends, [expected]);
    }
}
