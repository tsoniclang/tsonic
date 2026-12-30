import { addExecutor, addFrame } from "../entry/executor.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { bodyClient, compileEntries, readBody } from "../bodies.mjs";
import { followCleanup } from "../bodies/execution/selected/cleanup.mjs";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { initialGuards, joinedGuards, terminalClear, loopClear, waitClear, protectedClear } from "./guards.mjs";
import { closePermission, endPermissions, endSafety } from "./async-end.mjs";
import { priorAssignments, fieldAssignments } from "./history.mjs";
import { presentPayload, specializedStores, statementChoices, foldedStatement } from "./specialization.mjs";
import { partialConstructor, listOperations, zeroFill } from "./shortening.mjs";
import {
    acknowledgement,
    emissionCoverage,
    labelCoverage,
    reachableEmission,
    sequentialCoverage,
} from "./emission.mjs";

let api;
before(async () => {
    api = await bodyClient([
        "test/program/bodies/phase.tsonic.ts",
        "test/program/bodies/read.tsonic.ts",
        "test/program/bodies/variants.tsonic.ts",
        "test/program/bodies/coverage.tsonic.ts",
        "test/program/control/async-end.tsonic.ts",
    ]);
});

test("async sequence releases carry the wait permission through both projections", () => endPermissions(api));
test("closing a suspended body cannot wait for a second close", () => closePermission(api));
test("only waiting end protocols cross live guards and loans in release order", () => endSafety(api));
test("a shared finalizer needs definite assignment but exclusive returns write only once", () => joinedGuards(api));
test("a guard needs its initial write only when a path observes it before replacement", () =>
    initialGuards(api, compile));
test("a clear on a returning arm and the clear after the last sample are dead", () => terminalClear(api, compile));
test("the next loop iteration samples a clear before its replacement", () => loopClear(api, compile));
test("the close of a wait observes a clear before suspension", () => waitClear(api, compile));
test("a clear survives the handler and the resumption of a pending return", () => protectedClear(api, compile));

test("write history survives a move and expires at each fresh declaration", () => priorAssignments(compile));
test("a constructor tracks prior installations independently for each field", () => fieldAssignments(api));

test("a selected present payload supplies its own typed save", () => presentPayload(api));
test("statement choices hand off each reached task and have no value", () =>
    statementChoices(api, compile, (client, project) => {
        addExecutor(client, project);
        addFrame(client, project);
    }));
test("a proven present statement only observes its input", () => foldedStatement(api));
test("a specialized conversion keeps its staging write apart from the destination", () => specializedStores(api));

test("a failed clear ends the partial receiver and then the unconsumed constructor argument", () =>
    partialConstructor(api));
test("resize, indexed replacement and pop have separate release sites", () => listOperations(api));
test("a zero fill owns no previous element", () => zeroFill(api));
test("handling one signal covers exactly its own selected rows, irrespective of planning reads", () =>
    emissionCoverage(api));
test("unreachable phases carry no signal obligations and reject handling", () => reachableEmission(api));
test("native labels cover only their constant keys and joint decision", () => labelCoverage(api));
test("native order covers a local completion but never a break or test", () => sequentialCoverage(api));

function compile(text, driver = null) {
    const select = compileEntries(api, text, driver);
    return (name = "run") => ({ ...readBody(api, select(name)), source: text });
}

test("finalizer fallthrough keeps precisely the waits that selected interface calls can enter", () => {
    for (const caught of [false, true]) {
        for (const fails of [false, true]) {
            const body = compile(`
            interface Maker<T> { make(n: int32): origins<T, never>; }
            class Local implements Maker<int32> {
                constructor() {}
                make(n: int32): int32 {
                    ${fails ? 'if (n < 0) throw new Error("input");' : ""}
                    return n;
                }
            }
            export function run(n: int32): int32 {
                const job: Maker<int32> = new Local();
                let result: int32 = 0;
                try { result = job.make(n); }
                ${caught ? "catch (e) { result = -1; }" : ""}
                finally { result += 1; }
                return result;
            }
        `)();
            const region = body.named("protected")[0].value;
            const finalizer = body.statements[region.finalizer.position].value;
            const rows = [body.event(finalizer.fallthrough).outcomes.value].flat();
            assert.equal(rows.length, fails ? 2 : 1);
            const entries = [body.event(finalizer.enter).outcomes.value].flat();
            for (const row of rows) {
                const wait = row.context.waiting[0];
                assert.deepEqual(entries[wait.entry].context, row.context);
            }
        }
    }
});

function enteredAt(body, arrival) {
    assert.equal(api.variantArrival(arrival), "FinalizeAt");
    const destination = arrival.value;
    const sequence = body.statements[destination.body.position].value;
    const rows = [body.event(sequence.enter).outcomes.value].flat();
    assert.ok(Number.isInteger(destination.context) && destination.context < rows.length);
    const active = rows[destination.context].context;
    assert.ok(active.waiting.length);
    assert.equal(active.waiting[0].entry, destination.context);
    assert.equal(api.eventIndex(body.event(sequence.enter), active), destination.context);
    return active;
}

function checkNamedArrivals(body) {
    for (const row of [...body.statements, ...body.expressions]) {
        for (const event of row.events) {
            for (const outcomes of [event.outcomes.value].flat()) {
                for (const signal of ["completed", "failed", "left", "yes", "no", "exhausted", "closed"]) {
                    const path = outcomes[signal]?.value;
                    if (path?.next) {
                        assert.notEqual(api.phaseName(body.event(path.next).phase), "ProofOnly");
                    }
                    const transfer = path?.transfer;
                    if (transfer) {
                        for (const target of [transfer.arrival, ...transfer.continuation]) {
                            if (target.value.node) {
                                assert.notEqual(api.phaseName(body.event(target.value).phase), "ProofOnly");
                            }
                        }
                    }
                }
            }
        }
    }
}

test("a protected sequence completes directly at its finalizer", () => {
    const body = compile(`
        export function* run(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
    `)();
    const region = body.named("protected")[0].value;
    const leave = body.statements[region.body.position].value.fallthrough;
    const end = body.event(leave).outcomes.value.completed.value.transfer;
    assert.deepEqual(end.arrival.value.body, region.finalizer);
    assert.deepEqual(enteredAt(body, end.arrival).waiting[0].pending, end.pending);
    assert.equal(end.continuation.length, 1);
    const departure = explicitLeave(body, "ThrowValue");
    assert.equal(api.variantReason(departure.pending.reason), "Raise");
    assert.equal(api.variantArrival(departure.arrival), "Finish");
    assert.ok(departure.pending.payload);
    checkNamedArrivals(body);
});

test("a traversal in finally shares its local fallthrough and preserves the three actual resumptions", () => {
    const body = compile(`
        export function run(a: int32[], n: int32): int32 {
            let sum = 0;
            try {
                if (n === 1) return 1;
                if (n === 2) throw new Error("oops");
            } finally {
                for (const x of a) { sum += x; }
            }
            return sum;
        }
    `)();
    const loop = body.named("traversal")[0].value;
    const inner = body.statements[loop.body.position].value;
    const exhausted = body.event(loop.exhausted);
    assert.equal(exhausted.resumesWaiting, false);
    assert.deepEqual(exhausted.outcomes.value.context, { waiting: [], closing: [] });
    assert.deepEqual(exhausted.outcomes.value.left.value.transfer.arrival.value, loop.onBreak);
    assert.equal(body.event(inner.fallthrough).resumesWaiting, false);
    const current = body.event(inner.fallthrough).outcomes.value;
    assert.deepEqual(current.context.waiting, []);
    assert.deepEqual(current.completed.value.transfer.arrival.value, loop.onContinue);
    const region = body.named("protected")[0].value;
    const outer = body.statements[region.finalizer.position].value;
    assert.equal(body.event(outer.fallthrough).resumesWaiting, true);
    const cases = body.event(outer.fallthrough).outcomes.value;
    assert.equal(cases.length, 3);
    assert.equal(new Set(cases.map(row => row.context.waiting[0].pending.reason.tag)).size, 3);
    for (const row of cases) {
        assert.deepEqual(row.completed.value.transfer.arrival.value, region.after);
    }
    checkNamedArrivals(body);
});

test("only a finalizer that resumes without work can end directly", () => {
    const select = compile(`
        function* pending(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class Resource {
            items: Sequence<int32>;
            constructor() { this.items = pending(); }
        }
        function parse(n: int32): int32 {
            if (n < 0) { throw new Error("parse"); }
            return n;
        }
        function finish(): void {}
        export function choose(n: int32): int32 {
            try { return parse(n); }
            catch (error) { return -1; }
            finally { finish(); }
        }
        export function release(n: int32): int32 {
            try { return parse(n); }
            finally { const resource = new Resource(); }
        }
        export function override(n: int32): int32 {
            try { return parse(n); }
            finally { return -1; }
        }
        export function empty(n: int32): int32 {
            try { return n; }
            finally {}
        }
    `);
    for (const [name, resumes] of Object.entries({ choose: true, release: false, override: false, empty: true })) {
        const body = select(name);
        const region = body.named("protected")[0].value;
        const finalizer = body.statements[region.finalizer.position].value;
        const event = body.event(finalizer.fallthrough);
        assert.equal(event.resumesWaiting, resumes, name);
        assert.equal(body.event(body.statements[region.body.position].value.fallthrough).resumesWaiting, false);
        if (name === "choose") {
            const outcomes = event.outcomes.value;
            assert.equal(outcomes.length, 2);
            const arrivals = body.statements
                .filter(row => api.variantStatement(row.row.kind) === "ReturnValue")
                .map(
                    row =>
                        row.events.find(item => api.phaseName(item.phase) === "Leave").outcomes.value.left.value
                            .transfer.arrival,
                );
            assert.equal(new Set(arrivals.map(item => item.value.context)).size, 2);
            const [first, second] = arrivals.map(arrival => enteredAt(body, arrival));
            // Both returns share the result slot and every other field.
            // Only their finalizer entries distinguish the active transfers.
            assert.deepEqual(second, {
                ...first,
                waiting: [{ ...first.waiting[0], entry: arrivals[1].value.context }],
            });
            for (const active of [first, second]) {
                assert.deepEqual(api.eventAt(event, api.eventIndex(event, active)).context, active);
            }
            assert.equal(new Set(outcomes.map(row => row.completed.value.transfer.entry.position)).size, 2);
            for (const row of outcomes) {
                assert.equal(api.variantReason(row.context.waiting[0].pending.reason), "ReturnResult");
                assert.deepEqual(row.completed.value.transfer.context, row.context);
                assert.deepEqual(row.completed.value.transfer.arrival.value, region.after);
            }
        }
    }
});

function leaveEvent(body, kind) {
    const row = body.statements.filter(s => api.variantStatement(s.row.kind) === kind).at(-1);
    return row.events.find(
        event => api.phaseName(event.phase) === "Leave" && [event.outcomes.value].flat().some(o => o.left),
    );
}

function explicitLeave(body, kind) {
    const row = leaveEvent(body, kind).outcomes.value;
    assert.ok(!Array.isArray(row));
    assert.deepEqual(row.context, { waiting: [], closing: [] });
    const path = row.left.value.transfer;
    assert.deepEqual(path.context, row.context);
    assert.deepEqual(path.continuation, []);
    return path;
}

test("an overriding return keeps operand evaluation contextual until the leave", () => {
    const body = compile(`
        function compute(n: int32): int32 {
            if (n < 0) throw new Error("operand");
            return n + 1;
        }
        export function run(n: int32): int32 {
            try { if (n === 1) return 1; throw new Error("first"); }
            finally { return compute(n); }
        }
    `)();
    const call = body
        .named("call")
        .find(row => body.source.slice(row.row.site.start, row.row.site.end) === "compute(n)");
    const cases = body.event(call.value.invoke).outcomes.value;
    assert.equal(cases.length, 2);
    for (const row of cases) {
        assert.equal(row.context.waiting.length, 1);
        assert.ok(row.failed.value.transfer);
    }
    const transfer = explicitLeave(body, "ReturnValue");
    assert.equal(api.variantReason(transfer.pending.reason), "ReturnResult");
    assert.ok(transfer.pending.payload);
});

test("a caught throw in finally preserves the still active transfer", () => {
    const body = compile(`
        export function run(n: int32): int32 {
            try { if (n === 1) return 1; throw new Error("first"); }
            finally {
                try { throw new Error("other"); } catch (e) {}
            }
        }
    `)();
    const rows = leaveEvent(body, "ThrowValue").outcomes.value;
    assert.equal(rows.length, 2);
    for (const row of rows) {
        assert.equal(row.context.waiting.length, 1);
        assert.equal(api.variantArrival(row.left.value.transfer.arrival), "CatchAt");
    }
});

test("replacing a whole owner preserves its first acquisition, moving it away breaks the interval", () => {
    const select = compile(`
        function* source(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class File {
            n: int32;
            items: Sequence<int32>;
            constructor(n: int32) { this.n = n; this.items = source(); }
        }
        function load(n: int32): File {
            if (n < 0) throw new Error("open");
            return new File(n);
        }
        function consume(file: owned<File>): void {}
        export function change(a: int32, b: int32): int32 {
            let file = load(a);
            file = load(b);
            return file.n;
        }
        export function moved(a: int32, b: int32): int32 {
            let file = load(a);
            consume(move(file));
            file = load(b);
            return file.n;
        }
    `);
    for (const name of ["change", "moved"]) {
        const body = select(name);
        const declaration = body.named("declare")[0].value;
        const block = body.named("sequence")[0].value;
        for (const keep of [false, true]) {
            const plan = api.cleanupOf(body.sample, keep);
            const ends = plan.regions[block.scope.position].form.value.ends;
            assert.equal(ends.length, 1);
            assert.deepEqual(ends[0].work.value.value.root.value, declaration.binding);
            assert.ok(ends[0].fails);
            if (name === "change") {
                assert.equal(api.variantAcquisition(ends[0].activeFrom), "Point");
                assert.deepEqual(ends[0].activeFrom.value, declaration.complete);
            } else {
                assert.equal(ends[0].activeFrom, null);
            }
        }
    }
});

test("a retained storage duty keeps its acquisition across occupied replacements only", () => {
    const select = compile(`
        function consume(values: owned<int32[]>): void {}
        export function change(n: int32): int32 {
            let values: int32[] = [];
            values = [n];
            values = [n + 1];
            return values[0];
        }
        export function input(values: owned<int32[]>, n: int32): int32 {
            values = [n];
            return values[0];
        }
        export function refill(n: int32): int32 {
            let values: int32[] = [];
            consume(move(values));
            values = [n];
            return values[0];
        }
    `);
    for (const name of ["change", "input", "refill"]) {
        const body = select(name);
        const scope = body.named("sequence")[0].value.scope;
        const plan = api.cleanupOf(body.sample, true);
        const region = plan.regions[scope.position];
        assert.equal(api.variantRegion(region.form), "Ordered");
        const ends = region.form.value.ends;
        assert.equal(ends.length, 1);
        const [end] = ends;
        assert.equal(api.variantWork(end.work), "ReleaseStorage");
        assert.equal(api.bindingAt(body.sample, end.work.value.binding).name, "values");
        assert.equal(end.condition, null);
        assert.equal(end.fails, false);
        if (name === "input") {
            assert.equal(api.variantAcquisition(end.activeFrom), "Enter");
        } else if (name === "change") {
            assert.equal(api.variantAcquisition(end.activeFrom), "Point");
            assert.deepEqual(end.activeFrom.value, body.named("declare")[0].value.complete);
        } else {
            assert.equal(end.activeFrom, null);
        }
        assert.equal(api.cleanupOf(body.sample, false).regions[scope.position], null);
    }
});

test("an absent local successor creates no checked completion on a proof step or protected entry", () => {
    const body = compile(`
        export function run(n: int32): int32 {
            try { return n; } finally { return 2; }
        }
    `)();
    for (const name of ["Enter", "ProofOnly"]) {
        const events = body.statements.flatMap(node =>
            node.events.filter(
                e => e.reachable && api.phaseName(e.phase) === name && (name !== "Enter" || node.name === "protected"),
            ),
        );
        assert.ok(events.length > 0);
        for (const event of events) {
            const answer = api.eventAt(event, 0).completed;
            assert.ok(answer === null || api.variantOutcome(answer) === "ContinueHere");
        }
    }
});

test("traversal exhaustion ends the cursor before the source on one departure", () => {
    const body = compile(`
        import { operators } from "lang:arithmetic";
        class Walk {
            values: borrow<int32[], values>;
            constructor(values: int32[]) { this.values = values; }
            [operators.next](this: mut<Walk>): int32 | null { return null; }
            @drop release(this: mut<Walk>): void {}
        }
        class Bag {
            items: int32[];
            constructor() { this.items = [1]; }
            [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
            @drop release(this: mut<Bag>): void {}
        }
        export function run(): int32 {
            let total = 0;
            for (const item of new Bag()) { total += item; }
            return total;
        }
    `)();
    const traversal = body.named("traversal")[0];
    const row = traversal.value;
    const { advance } = row.protocol.value;
    assert.deepEqual(advance.handoff, row.request);
    assert.ok(advance.decision);
    assert.deepEqual(advance.decision.node.value, advance.expression);
    const test = body.event(advance.decision);
    assert.equal(api.phaseName(test.phase), "Test");
    const choice = api.eventAt(test, 0);
    assert.deepEqual(choice.yes.value.transfer.arrival.value, row.exhausted);
    assert.deepEqual(choice.no.value.transfer.arrival.value, test.point);
    assert.deepEqual(choice.completed.value.transfer.arrival.value, row.deliver.point);
    const exit = body.event(row.onBreak).outcomes.value.completed.value.transfer;
    assert.equal(exit.crossed.length, 2);
    assert.notDeepEqual(exit.crossed[0], exit.crossed[1]);
    for (const keep of [false, true]) {
        const plan = api.cleanupOf(body.sample, keep);
        const cursor = plan.entries[exit.entry.position];
        const source = plan.entries[cursor.success.value.position];
        assert.deepEqual([cursor.scope, source.scope], exit.crossed);
        for (const entry of [cursor, source]) {
            assert.ok(entry.start.value.index !== undefined || entry.start.value.plan !== undefined);
        }
    }
});

test("a failing invocation in finally keeps its temporary cleanup on the escaping path", () => {
    const select = compile(`
        function* pending(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class Resource {
            items: Sequence<int32>;
            constructor() { this.items = pending(); }
        }
        function send(file: Resource, n: int32): void {
            if (n < 0) throw new Error("send");
        }
        export function escape(n: int32): void {
            try { if (n === 1) throw new Error("first"); }
            finally { send(new Resource(), n); }
        }
        export function caught(n: int32): void {
            try { if (n === 1) throw new Error("first"); }
            finally { try { send(new Resource(), n); } catch (inner) {} }
        }
    `);
    for (const name of ["escape", "caught"]) {
        const body = select(name);
        const call = body
            .named("call")
            .find(row => body.source.slice(row.row.site.start, row.row.site.end) === "send(new Resource(), n)");
        const event = body.event(call.value.invoke);
        const rows = [event.outcomes.value].flat();
        assert.equal(rows.length, name === "escape" ? 1 : 2, name);
        for (const row of rows) {
            const path = row.failed.value;
            assert.deepEqual(path.fault, event.site);
            assert.equal(api.variantReason(path.transfer.pending.reason), "Raise");
            assert.equal(row.context.waiting.length, name === "escape" ? 0 : 1);
            assert.equal(api.variantArrival(path.transfer.arrival), name === "escape" ? "Finish" : "CatchAt");
            const plan = api.cleanupOf(body.sample, true);
            const entry = plan.entries[path.transfer.entry.position];
            assert.ok(entry.start.value.index !== undefined || entry.start.value.plan !== undefined);
        }
    }
});

test("an empty test scope enters the constant condition of a branch", () => {
    const select = compile(`
        export function yes(): int32 { if (true) return 1; return 0; }
        export function no(): int32 { if (false) return 1; return 0; }
        export function chain(n: int32): int32 { if (n === 0) return 2; else if (false) return 1; return 0; }
    `);
    for (const name of ["yes", "no", "chain"]) {
        const body = select(name);
        const branch = body.named("branch").at(-1).value;
        assert.ok(branch.test.decision);
        checkNamedArrivals(body);
        if (name !== "chain") {
            const root = body.named("sequence")[0].value;
            const first = body.event(root.enter).outcomes.value.completed.value.transfer.arrival.value;
            assert.deepEqual(first.node.value, branch.test.expression);
            assert.equal(first.phase, 0);
        }
    }
});

test("a loop enters its first child even after specialization removes the false arm", () => {
    const select = compile(`
        function cycle<T>(x: boolean): boolean {
            while (true) { if (x) break; }
            return x;
        }
        export function run(x: boolean): boolean { return cycle<int32>(x); }
        export function before(x: boolean): boolean { while (true) { if (x) break; } return x; }
        export function after(x: boolean): boolean { do { if (x) break; } while (x); return x; }
        export function always(x: boolean): boolean { for (;;) { if (x) break; } return x; }
    `);
    checkNamedArrivals(select());
    for (const name of ["before", "after", "always"]) {
        const body = select(name);
        const root = body.named("sequence")[0].value;
        const loop = body.named("loop")[0].value;
        const first = body.event(root.enter).outcomes.value.completed.value.transfer.arrival.value;
        assert.deepEqual(first.node.value, name === "before" ? loop.test.expression : loop.body);
        assert.equal(first.phase, 0);
        checkNamedArrivals(body);
    }
});

test("the false test has its own departure before the break destination", () => {
    const select = compile(`
        export function before(x: boolean): void { while (x) { break; } }
        export function after(x: boolean): void { do { continue; } while (x); }
        export function counted(x: boolean): void { for (let i = 0; x; i += 1) { break; } }
        export function always(): void { for (;;) { break; } }
    `);
    for (const name of ["before", "after", "counted"]) {
        const body = select(name);
        const loop = body.named("loop")[0].value;
        assert.ok(loop.test.decision);
        assert.notDeepEqual(loop.exhausted, loop.onBreak);
        const exit = body.event(loop.exhausted);
        assert.equal(api.phaseName(exit.phase), "Leave");
        const transfer = exit.outcomes.value.left.value.transfer;
        assert.equal(api.variantReason(transfer.pending.reason), "BreakTo");
        assert.deepEqual(transfer.arrival.value, loop.onBreak);
        if (name !== "after") {
            assert.notDeepEqual(leaveEvent(body, "BreakLoop").point, loop.exhausted);
        }
    }
    const always = select("always").named("loop")[0].value;
    assert.equal(always.test, null);
    assert.equal(always.exhausted, null);
});

test("a retained evaluation enters its child when the proof scope is empty", () => {
    const select = compile(`
        function choose<B extends comptime<boolean>>(): int32 { if (B) return 1; return 2; }
        export function run(): int32 { is<int64>(3); return choose<false>(); }
    `);
    const body = select();
    const root = body.named("sequence")[0].value;
    const first = body.event(root.enter).outcomes.value.completed.value.transfer.arrival.value;
    assert.deepEqual(first.node.value, body.statements[1].value.value.expression);
    assert.equal(first.phase, 0);
    checkNamedArrivals(body);
});

test("store and update share their installation while the finalizer keeps both normal waits", () => {
    const body = compile(`
        export function run(b: boolean): int32 {
            let n = 0;
            try { if (b) return 1; return 2; }
            finally { n += 1; n = 3; }
        }
    `)();
    const plan = api.cleanupOf(body.sample, false);
    const entries = new Set();
    for (const name of ["store", "update"]) {
        const point = body.named(name)[0].value.replace;
        const outcome = body.event(point).outcomes.value;
        assert.deepEqual(outcome.context, { waiting: [], closing: [] });
        const key = outcome.replacement;
        entries.add(key.position);
        assert.ok(plan.entries[key.position].install);
    }
    assert.equal(entries.size, 2);
    const finalizer = body.named("protected")[0].value.finalizer;
    assert.equal(body.event(body.statements[finalizer.position].value.fallthrough).outcomes.value.length, 2);
});

test("an override inside a closing generator enters the outer finalizer and resumes the new exit", () => {
    const body = compile(`
        function step(): never { throw new Error("step"); }
        export function* run(mode: owned<int32>): Sequence<int32> {
            let n = 0;
            for (let i = 0; i < 1; i = step()) {
                try {
                    try { yield 1; }
                    finally {
                        if (mode === 1) break;
                        if (mode === 2) return;
                        continue;
                    }
                } finally { n += 1; }
            }
        }
    `)();
    const loop = body.named("loop")[0].value;
    const outer = body.named("protected")[0].value.finalizer;
    for (const [kind, reason, resume] of [
        ["BreakLoop", "BreakTo", loop.onBreak],
        ["ContinueLoop", "ContinueAt", loop.onContinue],
        ["ReturnValue", "ReturnResult", null],
    ]) {
        const answer = leaveEvent(body, kind).outcomes.value;
        assert.deepEqual(answer.context, { waiting: [], closing: [] });
        const path = answer.left.value.transfer;
        assert.equal(api.variantReason(path.pending.reason), reason);
        assert.deepEqual(path.arrival.value.body, outer);
        const active = enteredAt(body, path.arrival);
        assert.deepEqual(active.waiting[0].pending, path.pending);
        assert.deepEqual(active.waiting[0].resume, path.continuation);
        assert.equal(path.continuation.length, 1);
        if (resume === null) {
            assert.equal(api.variantArrival(path.continuation[0]), "Finish");
        } else {
            assert.deepEqual(path.continuation[0].value, resume);
        }
    }
});

test("a break local to a finalizer preserves the pending return", () => {
    const body = compile(`
        export function run(b: boolean): int32 {
            try { if (b) return 1; return 2; }
            finally { while (true) { break; } }
        }
    `)();
    const answers = leaveEvent(body, "BreakLoop").outcomes.value;
    assert.equal(answers.length, 2);
    for (const answer of answers) {
        assert.equal(api.variantReason(answer.context.waiting[0].pending.reason), "ReturnResult");
    }
});

test("a whole input owes cleanup even on early failure, a moved input has no protected interval", () => {
    const select = compile(`
        function* source(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class File {
            items: Sequence<int32>;
            constructor() { this.items = source(); }
        }
        function consume(file: owned<File>): void {}
        function check(fail: boolean): void {
            if (fail) throw new Error("open");
        }
        export function early(file: owned<File>, other: owned<File>, fail: boolean): void {
            check(fail);
            if (fail) return;
            file = new File();
        }
        export function moved(file: owned<File>, leave: boolean): void {
            if (leave) {
                consume(move(file));
                return;
            }
            check(leave);
        }
    `);
    for (const name of ["early", "moved"]) {
        const body = select(name);
        const scope = body.named("sequence")[0].value.scope;
        for (const keep of [false, true]) {
            const cleanup = api.cleanupOf(body.sample, keep);
            const region = cleanup.regions[scope.position];
            assert.deepEqual(region.enter, body.named("sequence")[0].value.enter);
            assert.equal(api.variantRegion(region.form), "Ordered");
            const ends = region.form.value.ends;
            assert.equal(ends.length, name === "early" ? 2 : 1);
            for (const end of ends) {
                assert.equal(end.condition, null);
                assert.ok(end.fails);
                if (name === "early") {
                    assert.equal(api.variantAcquisition(end.activeFrom), "Enter");
                } else {
                    assert.equal(end.activeFrom, null);
                }
            }
        }
    }
});

test("only an exit before invocation ends the prepared once callee", () => {
    const body = compile(`
        class Token {
            constructor() {}
            @drop end(this: mut<Token>): void {}
        }
        function consume(token: owned<Token>, n: int32): int32 {
            if (n < 0) throw new Error("invocation");
            return n;
        }
        function argument(n: int32): int32 {
            if (n === 0) throw new Error("argument");
            return n;
        }
        export function run(n: int32): int32 {
            const token = new Token();
            const job: once<(v: int32) => int32> = move((v: int32): int32 => consume(move(token), v));
            return move(job)(argument(n));
        }
    `)();
    const call = body.named("call").find(row => row.value.callee !== null);
    const saved = call.value.callee.save;
    assert.ok(saved);
    const argument = body.expression(call.value.inputs[0]).value;
    const preparation = body.event(argument.invoke).outcomes.value;
    const invocation = body.event(call.value.invoke).outcomes.value;
    const plan = api.cleanupOf(body.sample, false);
    for (const [exit, expected] of [
        [preparation.failed, 1],
        [invocation.completed, 0],
        [invocation.failed, 0],
    ]) {
        const ended = [];
        followCleanup(api, plan, exit.value.transfer.entry, null, {
            end: work => {
                ended.push(work.value.root.value.position);
            },
        });
        assert.equal(ended.filter(id => id === saved.position).length, expected);
    }
});

test("a saved predicate ends its temporary at handoff before either branch", () => {
    const select = compile(`
        class Log {
            value: int32;
            constructor() { this.value = 0; }
        }
        class Stamp {
            log: mut<Log>;
            constructor(log: mut<Log>) { this.log = log; }
            @drop record(this: mut<Stamp>): void { this.log.value += 1; }
        }
        function test(value: Stamp, flag: boolean): boolean { return flag; }
        export function run(flag: boolean): int32 {
            let log = new Log();
            if (test(new Stamp(log), flag)) return log.value;
            return 10 + log.value;
        }
        export function chained(a: boolean, b: boolean): int32 {
            let log = new Log();
            if (test(new Stamp(log), a)) return log.value;
            else if (test(new Stamp(log), b)) return log.value;
            return 10 + log.value;
        }
    `);
    for (const name of ["run", "chained"]) {
        const body = select(name);
        const branches = body.statements.filter(row => api.variantStatement(row.row.kind) === "Branch");
        assert.equal(branches.length, name === "run" ? 1 : 2);
        for (const branch of branches) {
            const test = branch.value.test;
            const stamp = body.expression(test).value.inputs[0].save;
            assert.ok(stamp);
            const accept = body.event(test.handoff);
            assert.equal(api.phaseName(accept.phase), "Install");
            assert.equal(test.handoff.node.value.position, branch.position);
            const finish = accept.outcomes.value.completed.value.transfer;
            assert.deepEqual(finish.arrival.value, test.decision);
            const ended = [];
            const plan = api.cleanupOf(body.sample, false);
            const temporary = plan.regions.filter(
                region =>
                    region !== null &&
                    api.variantRegion(region.form) === "Ordered" &&
                    region.form.value.ends.some(end => end.work.value.value?.root.value.position === stamp.position),
            );
            assert.equal(temporary.length, 1);
            assert.equal(temporary[0].enter, null);
            followCleanup(api, plan, finish.entry, null, {
                end: work => {
                    ended.push(work.value.root.value);
                },
            });
            assert.deepEqual(ended, [stamp]);
            const decision = body.event(test.decision);
            assert.equal(api.phaseName(decision.phase), "Test");
            assert.ok(decision.outcomes.value.yes);
            assert.ok(decision.outcomes.value.no);
        }
    }
});

test("each retained switch key hands its truth value to the statement before deciding", () => {
    const body = compile(`
        export function run(x: int32): int32 {
            switch (x) {
                case 1: case 2: return 1;
                case 3: return 3;
                default: return 4;
            }
        }
    `)();
    const statement = body.statements.find(row => api.variantStatement(row.row.kind) === "Choose");
    const keys = statement.value.arms.flatMap(arm => arm.keys);
    assert.equal(keys.length, 3);
    const installations = new Set();
    for (const key of keys) {
        assert.equal(api.phaseName(body.event(key.handoff).phase), "Install");
        assert.equal(key.handoff.node.value.position, statement.position);
        installations.add(key.handoff.phase);
        assert.equal(api.phaseName(body.event(key.decision).phase), "Test");
        assert.deepEqual(key.decision.node.value, key.expression);
    }
    assert.equal(installations.size, keys.length);
});

test("selection rejects a predicate that hides the truth-value installation at its later decision", () => {
    const source = "export function run(b: boolean): int32 { if (b) return 1; return 2; }";
    const result = api.checkSource(build(api, projectOf({ library: true, source, ambient: { app: ["lang:all"] } })));
    assert.deepEqual(result.diagnostics, []);
    const assembly = result.assembly;
    assert.equal(api.publicationIssue(assembly), null);
    const rows = api.entryStructure(assembly);
    const test = rows.statements.find(row => row.kind.value.test?.decision).kind.value.test;
    assert.notDeepEqual(test.take, test.decision);
    test.take = structuredClone(test.decision);
    assert.ok(api.publicationIssue(assembly));
});

test("implicit faults in finally share only failures that replace the pending transfer", () => {
    const select = compile(`
        export function escape(xs: int32[], i: uint32, fail: boolean): void {
            try { if (fail) throw new Error("first"); }
            finally { const v = xs[i]; const w = v / v; }
        }
        export function caught(xs: int32[], i: uint32, fail: boolean): void {
            try { if (fail) throw new Error("first"); }
            finally { try { const v = xs[i]; const w = v / v; } catch (inner) {} }
        }
    `);
    for (const name of ["escape", "caught"]) {
        const body = select(name);
        const faults = body.expressions
            .flatMap(row => row.events)
            .filter(event => event.check !== null && [event.outcomes.value].flat().some(row => row.failed?.value));
        const phases = new Map();
        for (const event of faults) {
            const text = body.source.slice(event.site.start, event.site.end);
            assert.ok(!phases.has(text));
            phases.set(text, api.phaseName(event.phase));
            const cases = [event.outcomes.value].flat();
            assert.equal(cases.length, name === "escape" ? 1 : 2, text);
            for (const row of cases) {
                const path = row.failed.value;
                assert.deepEqual(path.fault, event.site);
                assert.ok(row.completed.value.transfer);
                assert.equal(api.variantReason(path.transfer.pending.reason), "Raise");
                assert.equal(row.context.waiting.length, name === "escape" ? 0 : 1);
                assert.equal(api.variantArrival(path.transfer.arrival), name === "escape" ? "Finish" : "CatchAt");
            }
        }
        assert.deepEqual(
            phases,
            new Map([
                ["xs[i]", "Check"],
                ["v / v", "Observe"],
            ]),
        );
    }
});

function checkGuardSources(plan) {
    const sources = new Set();
    const required = new Set();
    const id = guard => [guard.scope.position, guard.position].join("/");
    function changes(rows) {
        for (const change of rows) {
            (change.value ? sources : required).add(id(change.guard));
            if (change.unless) {
                required.add(id(change.unless));
            }
        }
    }
    for (const region of plan.regions) {
        if (region === null) {
            continue;
        }
        changes(region.initial);
        for (const end of region.form.value.ends ?? []) {
            if (end.condition !== null) {
                required.add(id(end.condition));
            }
            changes(end.before);
        }
    }
    for (const entry of plan.entries) {
        for (const sample of entry.sample) {
            required.add(id(sample));
        }
        changes(entry.changes);
    }
    for (const general of plan.generals) {
        for (const { value } of general.steps) {
            if (value.sample) {
                required.add(id(value.sample));
            } else {
                changes(value.before);
            }
        }
    }
    for (const guard of required) {
        assert.ok(sources.has(guard), "guard is sampled or cleared without a source " + guard);
    }
}

test("a conditional discard sets presence on declaration completion before an early return", () => {
    const body = compile(`
        class File {
            number: int32;
            constructor(number: int32) { this.number = number; }
            @drop close(this: mut<File>): void { this.number += 1; }
        }
        function discard(it: owned<File>): void {}
        export function run(early: boolean, close: boolean): File | null {
            const guard = new File(1);
            const item = new File(2);
            if (close) discard(move(guard));
            if (early) return null;
            return move(item);
        }
    `)();
    const declaration = body.named("declare")[0].value;
    const accepted = body.event(declaration.complete).outcomes.value;
    assert.equal(accepted.replacement, null);
    for (const keep of [false, true]) {
        const plan = api.cleanupOf(body.sample, keep);
        checkGuardSources(plan);
        const region = plan.regions[body.named("sequence")[0].value.scope.position];
        const [initial] = region.initial;
        assert.equal(initial.value, false);
        const entry = plan.entries[accepted.completed.value.transfer.entry.position];
        assert.deepEqual(entry.changes, [{ guard: initial.guard, value: true, unless: null }]);
        assert.ok(
            plan.entries.some(row =>
                row.changes.some(
                    change =>
                        !change.value &&
                        change.guard.scope.position === initial.guard.scope.position &&
                        change.guard.position === initial.guard.position,
                ),
            ),
        );
    }
});

test("a local read and a successful call in finally keep one completion across throw and return", () => {
    const body = compile(`
        export function run(b: boolean, log: mut<int32[]>): void {
            try { if (b) { log.push(1); throw new Error("a"); } log.push(2); return; }
            finally { log.push(3); return; }
        }
    `)();
    const call = body
        .named("call")
        .find(row => body.source.slice(row.row.site.start, row.row.site.end) === "log.push(3)");
    const read = body.named("read").find(row => row.row.site.start === call.row.site.start);
    const acquire = read.events.find(event => api.phaseName(event.phase) === "Acquire");
    for (const event of [acquire, body.event(call.value.invoke)]) {
        const outcome = event.outcomes.value;
        assert.deepEqual(outcome.context, { waiting: [], closing: [] });
        assert.ok(outcome.completed.value.transfer);
        assert.deepEqual(outcome.completed.value.transfer.context, outcome.context);
    }
});

test("a call before an await shares only its local completion across finalizer contexts", () => {
    const body = compile(
        `
        class View { n: borrow<int32,x>; constructor(x: int32) { this.n = x; } }
        async function pause(): Task<int32> { return 42; }
        export async function run(v: owned<View>, b: owned<boolean>): Task<int32> {
            const x: int32 = 1;
            try { if (b) return 2; v = new View(x); }
            finally { await pause(); }
            return v.n;
        }
    `,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )();
    const call = body.named("call").find(row => body.source.slice(row.row.site.start, row.row.site.end) === "pause()");
    const answer = body.event(call.value.invoke).outcomes.value;
    assert.deepEqual(answer.context, { waiting: [], closing: [] });
    assert.ok(answer.completed.value.transfer);
    const suspend = body.named("wait")[0].events.find(event => api.phaseName(event.phase) === "Suspend");
    assert.equal(suspend.outcomes.value.length, 2);
    for (const context of suspend.outcomes.value) {
        assert.equal(context.context.waiting.length, 1);
    }
});

test("a failed end and a successful return enter the same finalizer with different pending reasons", () => {
    const body = compile(`
        function* source(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("end"); }
        }
        class File {
            items: Sequence<int32>;
            constructor() { this.items = source(); }
        }
        export function run(): int32 {
            try { const f = new File(); return 5; } finally {}
        }
    `)();
    const exit = leaveEvent(body, "ReturnValue").outcomes.value.left.value.transfer;
    const normal = enteredAt(body, exit.arrival);
    assert.equal(api.variantReason(normal.waiting[0].pending.reason), "ReturnResult");
    for (const keep of [true, false]) {
        const cleanup = api.cleanupOf(body.sample, keep);
        const prefix = cleanup.entries[exit.entry.position];
        assert.equal(api.variantStart(prefix.start), "NoWork");
        const failed = cleanup.entries[prefix.success.value.position].onFailure;
        assert.ok(failed);
        const failure = enteredAt(body, failed.arrival);
        assert.equal(api.variantReason(failure.waiting[0].pending.reason), "Raise");
        assert.deepEqual(failure.waiting[0].resume, failed.continuation);
        assert.notEqual(exit.arrival.value.context, failed.arrival.value.context);
    }
});

test("saved continuations retain the exact enclosing finalizer entry", () => {
    const body = compile(`
        export function run(n: owned<int32>): int32 {
            try {
                try { if (n < 0) throw new Error("oops"); return 2; }
                finally { n += 1; }
            } finally { n += 2; }
        }
    `)();
    for (const kind of ["ReturnValue", "ThrowValue"]) {
        const exit = leaveEvent(body, kind).outcomes.value.left.value.transfer;
        const inner = enteredAt(body, exit.arrival);
        const outer = enteredAt(body, inner.waiting[0].resume[0]);
        const inside = inner.waiting[0];
        const outside = outer.waiting[0];
        assert.deepEqual(inside.resume, exit.continuation);
        assert.deepEqual(outside.resume, exit.continuation.slice(1));
        if (kind === "ReturnValue") {
            assert.deepEqual(inside.pending, exit.pending);
            assert.deepEqual(outside.pending, exit.pending);
        } else {
            // Each protected statement saves the error in its own pending slot.
            for (const wait of [inside, outside]) {
                assert.equal(api.variantReason(wait.pending.reason), "Raise");
                assert.deepEqual(wait.pending.payload.owner, exit.pending.payload.owner);
            }
            assert.equal(new Set([exit.pending, inside.pending, outside.pending].map(p => p.payload.position)).size, 3);
        }
    }
});

test("explicit acknowledgement stays on the checked cell or storage operation", () => acknowledgement(api));
