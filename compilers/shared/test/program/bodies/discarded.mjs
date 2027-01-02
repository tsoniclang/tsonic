import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf, readFileOfCases } from "../../cases/read.mjs";
import { selection } from "./readings.mjs";

async function corpus(api, file, name) {
    const cases = await readFileOfCases(new URL("../../cases/corpus/", import.meta.url), file);
    const project = projectOf(cases.find(row => row.content.name === name).content);
    const answer = api.checkSource(build(api, project));
    assert.ok(answer.assembly, name);
    return entry => api.textBody(api.textSelection(answer.assembly, entry), entry, null);
}

function statement(api, body, index) {
    const root = api.textStatement(body, body.root).kind.value;
    return api.textStatement(body, root.children[index]).kind.value;
}

function savedCall(api, body, use) {
    assert.equal(use.discarded, true);
    const call = api.textExpression(body, use.expression);
    assert.equal(api.variantExpression(call.kind), "Call");
    assert.ok(use.save);
    assert.deepEqual(use.observe, call.kind.value.invoke);
    const event = call.events[use.observe.phase];
    assert.ok(event.reachable);
    return api.eventAt(event, 0);
}

function checkEnd(api, body, use) {
    const event = savedCall(api, body, use);
    const cleanup = api.textFullCleanup(body);
    const entry = cleanup.entries[event.completed.value.transfer.entry.position];
    assert.equal(api.variantStart(entry.start), "OrderedStart");
    const { form } = cleanup.regions[entry.scope.position];
    assert.equal(api.variantRegion(form), "Ordered");
    const end = form.value.ends[entry.start.value.index];
    assert.equal(api.variantWork(end.work), "EndValue");
    assert.deepEqual(end.work.value.value.root.value, use.save);
}

export async function discardedResults(api) {
    const operations = `
        export function run(xs: mut<int32[]>): int32 {
            xs.remove(0);
            return xs.remove(0);
        }
    `;
    const calls = api.textBody(selection(api, { library: true, source: operations }, "run"), "run", null);
    const droppedCall = statement(api, calls, 0).value;
    const returnedCall = statement(api, calls, 1).value;
    assert.equal(droppedCall.discarded, true);
    assert.equal(returnedCall.discarded, false);
    const removeCall = api.textExpression(calls, droppedCall.expression).kind.value;
    assert.equal(removeCall.inputs[0].discarded, false);

    // The end of the first result cannot be observed. That of the second one can.
    const silent = `
        class Text { names: string[]; constructor() { this.names = ["a"]; } }
        class Token { id: int32; constructor() { this.id = 1; } @drop close(this: mut<Token>): void { this.id = 0; } }
        function text(): Text { return new Text(); }
        function token(): Token { return new Token(); }
        function exchange<T>(rows: mut<T[]>, value: owned<T>): origins<T, rows> { rows.push(move(value)); return rows.remove(0); }
        export function run(rows: mut<(Text | null)[]>): void {
            text();
            token();
            const kept = text();
            exchange<Text | null>(rows, text());
        }
    `;
    const quiet = api.textBody(selection(api, { library: true, source: silent }, "run"), "run", null);
    const unobserved = statement(api, quiet, 0).value;
    assert.equal(unobserved.save, null);
    const temporary = quiet.bindings[unobserved.dropped.position];
    assert.equal(temporary.temporary, true);
    assert.deepEqual(temporary.type, api.textExpression(quiet, unobserved.expression).type);
    assert.equal(statement(api, quiet, 1).value.dropped, null);
    assert.ok(statement(api, quiet, 1).value.save);
    assert.equal(statement(api, quiet, 2).initial.dropped, null);
    // The result moves between two temporaries. The plan ends the last one.
    const exchanged = statement(api, quiet, 3).value;
    assert.equal(exchanged.save, null);
    assert.ok(exchanged.dropped);

    const pop = await corpus(api, "arrays/element-lifetimes", "pop-release-once");
    const dropped = pop("dropped");
    checkEnd(api, dropped, statement(api, dropped, 1).value);
    const remove = await corpus(api, "lists/release", "elements-with-a-cleanup");
    const run = remove("run");
    checkEnd(api, run, statement(api, run, 4).value);

    // A declaration still observes the returned value after the invocation.
    const last = pop("last");
    const initial = statement(api, last, 1).initial;
    const call = api.textExpression(last, initial.expression);
    assert.equal(initial.discarded, false);
    assert.equal(initial.save, null);
    assert.equal(api.phaseName(call.events[initial.observe.phase].phase), "Observe");
    assert.ok(initial.observe.phase > call.kind.value.invoke.phase);

    // A later argument cannot return. The first argument remains as a Prefix effect.
    const source = `
        class Token {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop close(this: mut<Token>): void { this.id = 0; }
        }
        function make(flag: boolean): Token {
            if (flag) throw new Error("fails");
            return new Token(3);
        }
        function consume(first: owned<Token>, next: int32): void {}
        function stop(): never { throw new Error("stop"); }
        export function run(flag: boolean): void { make(flag); consume(make(flag), stop()); }
    `;
    const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
    const first = statement(api, body, 0).value;
    const prefix = api.textExpression(body, statement(api, body, 1).value.expression);
    assert.equal(api.variantExpression(prefix.kind), "Prefix");
    const cleanup = api.textFullCleanup(body);
    for (const use of [first, prefix.kind.value.effects[0]]) {
        const event = savedCall(api, body, use);
        const failed = cleanup.entries[event.failed.value.transfer.entry.position];
        assert.equal(api.variantStart(failed.start), "NoWork");
    }
}
