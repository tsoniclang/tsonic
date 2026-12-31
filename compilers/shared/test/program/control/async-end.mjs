import assert from "node:assert/strict";
import { build, outcomeOf } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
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

const guardTypes = `
    import { MustNotSuspend } from "lang:capabilities";
    import { drop } from "lang:classes";
    class Guard implements MustNotSuspend {
        @drop close(this: mut<Guard>): void {}
    }
    function takeGuard(g: owned<Guard>): void {}
    function* bad(): Sequence<int32> {
        try { yield 1; } finally { throw new Error("end"); }
    }
    class Hook {
        box: borrow<Box, box>;
        constructor(box: Box) { this.box = box; }
        @drop close(this: mut<Hook>): void { const n = this.box.value; }
    }
    class Box { value: int32; constructor() { this.value = 5; } }
`;

function verifyEnd(api, declaration, waits) {
    const source = guardTypes + producer + "\nexport " + declaration;
    const project = build(api, projectOf({ library: true, source, ambient: { app: ["lang:all"] } }));
    if (waits !== null) {
        api.nativeSlots(project, api.endProtocol(waits));
    }
    const checked = api.checkSource(project);
    if (checked.assembly !== null) {
        return [];
    }
    const diagnostic = outcomeOf(api, checked);
    assert.ok(diagnostic.refused?.length, JSON.stringify(diagnostic));
    return [...new Set(diagnostic.refused.map(row => row.code))];
}

export function endSafety(api) {
    const cases = [
        ["async function run(): Task<void> { const g = new Guard(); const it = values(); takeGuard(move(g)); }", false],
        ["async function run(x: Box): Task<void> { const it = values(); const use = new Hook(x); }", false],
        ["async function run(): Task<void> { const it = values(); { const g = new Guard(); } }", false],
        ["async function run(x:Box): Task<int32> { {const it=values();consume(move(it));} return x.value; }", false],
        ["async function run(): Task<AsyncSequence<int32>> { const g = new Guard(); return values(); }", false],
        [
            "async function run(): Task<void>{ let it=values(); consume(move(it));const g=new Guard(); it=values(); }",
            false,
        ],
        [
            "async function run(take: owned<boolean>): Task<void> { const g = new Guard(); const it = values(); if(take){takeGuard(move(g));} else {consume(move(it));} }",
            true,
        ],
        ["async function run(x: Box): Task<void> { const use = new Hook(x); const it = values(); }", true],
        ["async function run(): Task<Guard> { const it = values(); return new Guard(); }", true],
        [
            'async function run(x:Box): Task<int32> { try { const it = values(); throw new Error("e"); } catch { return x.value; } }',
            true,
        ],
        ["async function run(x:Box): Task<int32> { while(true){ const it = values(); break; } return x.value; }", true],
        [
            "async function run(x: Box): Task<AsyncSequence<int32>> { try {const b=bad(); return values();} catch { const n=x.value; return values(); } }",
            true,
        ],
        ["async function run(): Task<void>{ let a={it: values()};const g=new Guard();a.it=values(); }", true],
        ["async function run(): Task<void>{ let a=[values()];const g=new Guard();a[0]=values(); }", true],
        ["async function run(): Task<void> { const guard = new Guard(); const it = values(); }", true],
        ["async function run(): Task<void> { const it = values(); const guard = new Guard(); }", false],
        ["function run(): void { const guard = new Guard(); const it = values(); }", false],
        [
            "async function run(): Task<void> { const guard = new Guard(); const it = values(); consume(move(it)); }",
            false,
        ],
        ["async function run(): Task<void> { let it = values(); const guard = new Guard(); it = values(); }", true],
        ["async function run(a: Box): Task<int32> { { const it = values(); } return a.value; }", true],
        ["async function run(a: Box): Task<int32> { const n = a.value; { const it = values(); } return n; }", false],
        ["async function run(a: Box): Task<int32> { let it = values(); it = values(); return a.value; }", true],
        ["async function run(): Task<void> { const it = values(); { const guard = new Guard(); return; } }", false],
        [
            'async function run(): Task<void> { const guard = new Guard(); const it = values(); throw new Error("e"); }',
            true,
        ],
        [
            "async function run(take: owned<boolean>): Task<void> { const guard = new Guard(); const it = values(); if (take) { consume(move(it)); } }",
            true,
        ],
        [
            "async function run(): Task<void> { try { return; } finally { const guard = new Guard(); const it = values(); } }",
            true,
        ],
    ];
    for (const [declaration, crosses] of cases) {
        for (const protocol of [null, false, true]) {
            const actual = verifyEnd(api, declaration, protocol);
            const expected = crosses && protocol ? ["SUSPEND03"] : [];
            assert.deepEqual(actual, expected, `${declaration} (waits ${protocol})`);
        }
    }
}
