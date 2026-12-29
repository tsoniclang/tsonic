import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { selection } from "./readings.mjs";

function statements(api, body, name) {
    return body.rows.statements.filter(row => api.variantStatement(row.kind) === name);
}

function checkItem(api, body, traversal, access) {
    const loop = traversal.kind.value;
    assert.equal(api.variantProtocol(loop.protocol), "Producer");
    assert.ok(loop.source.save);
    assert.notDeepEqual(loop.source.save, loop.item);
    const inner = api.textStatement(body, loop.body);
    assert.equal(api.variantStatement(inner.kind), "Offer");
    assert.deepEqual(inner.site, traversal.site);
    const offer = inner.kind.value;
    const item = api.textExpression(body, offer.value.expression);
    assert.deepEqual(item.site, traversal.site);
    assert.equal(api.variantExpression(item.kind), "Read");
    assert.deepEqual(item.kind.value.root.value, loop.item);
    assert.equal(api.variantAccess(offer.value.access), access);
    assert.deepEqual(offer.value.handoff, offer.transfer);
    assert.equal(offer.value.save, null);
    assert.equal(offer.waiting.cases.length, 1);
    const [state] = offer.waiting.cases;
    assert.ok(state.offer);
    assert.notDeepEqual(state.offer, loop.source.save);
    assert.ok(state.live.some(ref => ref.position === loop.source.save.position));
    assert.ok(state.live.some(ref => ref.position === state.offer.position));
    return inner;
}

function checkFailure(api) {
    const source = `
        function* items(flag: owned<boolean>): Sequence<int32> {
            if (flag) { throw new Error("request"); }
            try {
                yield 1;
            } finally { throw new Error("end"); }
        }
        export function* run(flag: owned<boolean>): Sequence<int32> {
            try { yield* items(flag); } catch { yield 2; }
        }
    `;
    const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
    const [guard] = statements(api, body, "Protected");
    const [traversal] = statements(api, body, "Traversal");
    const loop = traversal.kind.value;
    const offer = checkItem(api, body, traversal, "CopyValue");
    const request = traversal.events[loop.request.phase].outcomes.value.failed.value;
    assert.deepEqual(request.fault, traversal.site);
    assert.equal(api.variantArrival(request.transfer.arrival), "CatchAt");
    assert.deepEqual(request.transfer.arrival.value.handler, guard.kind.value.handler.body);

    // Closing at the offer ends the retained producer. A failure there skips the surrounding catch.
    const closed = offer.events[offer.kind.value.waiting.point.phase].outcomes.value.closed.value.transfer;
    const cleanup = api.textFullCleanup(body);
    let entry = cleanup.entries[closed.entry.position];
    const seen = new Set();
    while (api.variantStart(entry.start) === "NoWork") {
        assert.ok(!seen.has(entry.key.position));
        seen.add(entry.key.position);
        assert.notEqual(api.variantSuccess(entry.success), "Arrive");
        entry = cleanup.entries[entry.success.value.position];
    }
    assert.equal(api.variantStart(entry.start), "OrderedStart");
    const { form } = cleanup.regions[entry.scope.position];
    assert.equal(api.variantRegion(form), "Ordered");
    const end = form.value.ends[entry.start.value.index];
    assert.equal(api.variantWork(end.work), "EndValue");
    assert.deepEqual(end.work.value.value.root.value, loop.source.save);
    assert.ok(end.fails);
    assert.equal(api.variantReason(entry.onFailure.pending.reason), "Closing");
    assert.equal(api.variantArrival(entry.onFailure.arrival), "Finish");
    assert.deepEqual(entry.onFailure.continuation, []);
}

function checkLoan(api) {
    for (const [operand, code] of [
        ["item.items", "BODY04"],
        ["move(item.items)", "MOVE01"],
    ]) {
        const source = `
            class Box {}
            class Holder {
                items: Sequence<Box>;
                constructor(items: owned<Sequence<Box>>) { this.items = move(items); }
            }
            export function* run(xs: owned<Holder[]>): Sequence<Box> {
                for (const item of xs) { yield* ${operand}; }
            }
        `;
        const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
        const result = api.checkSource(build(api, project));
        assert.deepEqual(
            result.diagnostics.map(issue => issue.code),
            [code],
        );
        const { start, end } = result.diagnostics[0].site;
        assert.equal(source.slice(start, end), "item.items");
    }
}

export async function relay(api) {
    const source = await readFile("test/cases/corpus/concurrency/async/generators/forward-both-sequences.ts", "utf8");
    const body = api.textBody(selection(api, { library: true, source }, "run"), "both", null);
    const loops = statements(api, body, "Traversal");
    assert.equal(loops.length, 2);
    const [first, second] = loops;
    const waiting = first.kind.value.waiting;
    assert.deepEqual(waiting.point, first.kind.value.request);
    assert.notDeepEqual(waiting.pending, waiting.resume);
    assert.deepEqual(waiting.cases[0].outstanding, first.kind.value.source.save);
    assert.equal(waiting.cases[0].offer, null);
    assert.equal(second.kind.value.waiting, null);
    for (const loop of loops) {
        const inner = checkItem(api, body, loop, "CopyValue");
        assert.notDeepEqual(inner.kind.value.waiting.point, loop.kind.value.request);
    }

    const boxes = `
        class Box { n: int32; constructor() { this.n = 2; } }
        function* boxes(): Sequence<Box> { yield new Box(); }
        export function* run(): Sequence<Box> { yield* boxes(); }
    `;
    const moving = api.textBody(selection(api, { library: true, source: boxes }, "run"), "run", null);
    const [traversal] = statements(api, moving, "Traversal");
    checkItem(api, moving, traversal, "MoveValue");
    checkFailure(api);
    checkLoan(api);
}
