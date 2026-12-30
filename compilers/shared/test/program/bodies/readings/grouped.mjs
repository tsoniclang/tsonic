import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { selection } from "../readings.mjs";

function returned(api, source, kind) {
    const selected = selection(api, { library: true, source, turn: true }, "run");
    const body = api.textBody(selected, "run", null);
    const block = api.textStatement(body, body.root).kind.value;
    const last = api.textStatement(body, block.children.at(-1)).kind.value;
    const result = api.textExpression(body, last.value.expression).kind;
    assert.equal(api.variantExpression(result), kind);
    return { body, value: result.value };
}

function waitCases(api, body, use) {
    const row = api.textExpression(body, use.expression);
    assert.equal(api.variantExpression(row.kind), "Wait");
    assert.ok(row.kind.value.waiting.cases.length > 0);
    return row.kind.value.waiting.cases;
}

function kept(api, body, use, later) {
    assert.ok(use.save, "missing save for expression " + use.expression.position);
    assert.equal(api.textBinding(body, use.save.position).storage.suspended, true);
    assert.deepEqual(use.observe.node.value, use.expression);
    for (const { live } of waitCases(api, body, later)) {
        assert.ok(
            live.some(slot => slot.position === use.save.position),
            "save absent at later wait",
        );
    }
}

export async function joinedText(api) {
    const source = await readFile("test/cases/corpus/loans/choices/constant-choices/task-outlives-the-call.ts", "utf8");
    const { body, value } = returned(api, source, "Interpolate");
    assert.equal(value.parts.length, 5);
    const [first, colon, second, separator, last] = value.parts;
    waitCases(api, body, first);
    kept(api, body, first, second);
    kept(api, body, first, last);
    kept(api, body, second, last);
    assert.notEqual(first.save.position, second.save.position);
    assert.equal(colon.save, null);
    assert.equal(separator.save, null);
    assert.equal(last.save, null);
}

function asyncResult(api, result, expression, kind) {
    const source = `
        type R = { a: int32; b: int32; };
        async function n(): Task<int32> { return 3; }
        async function ns(): Task<int32[]> { return [1, 2]; }
        async function record(): Task<R> { return { a: 1, b: 2 }; }
        function pair(x: owned<int32>, y: owned<int32>): int32 { return x - y; }
        export async function run(): Task<${result}> { return ${expression}; }
    `;
    return returned(api, source, kind);
}

export function waitingOperands(api) {
    for (const [result, expression, kind] of [
        ["int32", "await n() + await n()", "Scalar"],
        ["boolean", "await n() < await n()", "Compare"],
        ["int32", "pair(await n(), await n())", "Call"],
    ]) {
        const { body, value } = asyncResult(api, result, expression, kind);
        const [first, second] = kind === "Call" ? value.inputs : [value.left, value.right];
        kept(api, body, first, second);
        assert.equal(second.save, null);
    }
    for (const [result, expression] of [
        ["int32[]", "[await n(), await n()]"],
        ["int32[2]", "[await n(), await n()]"],
        ["int32[3]", "[await n(), 2, await n()]"],
        ["int32[]", "[await n() + 1, await n()]"],
        ["R", "{a: await n(), b: await n()}"],
    ]) {
        const { body, value } = asyncResult(api, result, expression, "Construct");
        const first = value.parts[0].value;
        const last = value.parts.at(-1).value;
        assert.deepEqual(first.value.handoff, first.install);
        assert.deepEqual(last.value.handoff, last.install);
        assert.deepEqual(first.install, value.complete);
        assert.deepEqual(last.install, value.complete);
        kept(api, body, first.value, last.value);
    }
    const { body, value } = asyncResult(api, "R", "{ ...await record(), b: await n() }", "Construct");
    const [group, last] = value.parts;
    assert.equal(api.variantConstruction(group), "FieldGroup");
    const field = group.value.fields[0];
    assert.deepEqual(field.value.handoff, value.complete);
    assert.deepEqual(field.install, value.complete);
    assert.deepEqual(last.value.install, value.complete);
    kept(api, body, field.value, last.value.value);
}

export function waitingRanges(api) {
    const { body, value } = asyncResult(
        api,
        "int32[]",
        "[await n(), await n(), ...await ns(), await n(), ...await ns()]",
        "Construct",
    );
    const [first, second, range, item, tail] = value.parts;
    kept(api, body, first.value.value, second.value.value);
    const enter = first.value.install;
    assert.deepEqual(first.value.value.handoff, enter);
    assert.deepEqual(second.value.install, enter);
    assert.deepEqual(second.value.value.handoff, enter);
    assert.equal(api.phaseName(api.textExpression(body, enter.node.value).events[enter.phase].phase), "Enter");
    let previous = enter;
    assert.deepEqual(
        value.parts.map(part => api.variantConstruction(part)),
        ["Initializer", "Initializer", "AppendRange", "Initializer", "AppendRange"],
    );
    for (const part of [range.value, item.value, tail.value]) {
        const use = part.source ?? part.value;
        assert.deepEqual(use.handoff, part.install);
        assert.ok(part.install.phase > previous.phase);
        previous = part.install;
        for (const { live } of waitCases(api, body, use)) {
            assert.ok(live.some(slot => slot.position === value.receiver.position));
            assert.ok(live.every(slot => slot.position !== first.value.value.save.position));
        }
    }
}
