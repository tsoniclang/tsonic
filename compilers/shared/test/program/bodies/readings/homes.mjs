import assert from "node:assert/strict";
import { checked, selection } from "../readings.mjs";

// Inspect all arms of a failed cleanup. A guarded arm still has to name
// the right binding when its test succeeds. Entry references are local.
function released(api, plan, first) {
    const roots = new Set();
    const starts = [first];
    const entries = new Set();
    const steps = new Set();
    function inspect(work) {
        if (api.variantWork(work) !== "EndValue" || work.value.storageOnly) {
            return;
        }
        const root = work.value.value.root;
        if (api.variantRoot(root) === "BindingRef") {
            roots.add(root.value.position);
        }
    }
    while (starts.length) {
        const key = starts.pop();
        if (entries.has(key.position)) {
            continue;
        }
        entries.add(key.position);
        const entry = plan.entries[key.position];
        if (api.variantSuccess(entry.success) !== "Arrive") {
            starts.push(entry.success.value);
        }
        if (entry.onFailure !== null) {
            starts.push(entry.onFailure.entry);
        }
        const kind = api.variantStart(entry.start);
        if (kind === "OrderedStart") {
            const ordered = plan.regions[entry.scope.position].form.value;
            for (let i = entry.start.value.index; i < ordered.ends.length; i++) {
                inspect(ordered.ends[i].work);
            }
        }
        const pending = kind === "StepRef" ? [entry.start.value] : [];
        while (pending.length) {
            const ref = pending.pop();
            if (ref === null) {
                continue;
            }
            const step = plan.generals[ref.plan.position].steps[ref.position];
            if (steps.has(step)) {
                continue;
            }
            steps.add(step);
            const row = step.value;
            if (api.variantStep(step) === "Guarded") {
                pending.push(row.yes, row.no);
            } else {
                inspect(row.work);
                pending.push(row.success);
                if (row.failure !== null) {
                    starts.push(row.failure.entry);
                }
            }
        }
    }
    return roots;
}

function failed(api, row, visit) {
    for (const event of row.events) {
        const count = api.variantContexts(event.outcomes) === "Outcomes" ? 1 : event.outcomes.value.length;
        for (let i = 0; i < count; i++) {
            const failure = api.eventAt(event, i).failed;
            if (failure !== null && api.variantOutcome(failure) === "Path") {
                visit(failure.value.transfer.entry);
            }
        }
    }
}

// Each row lists the operand evaluated and the point at which the
// receiving aggregate owns it. Spread sources are acquired separately.
function elements(api, kind) {
    const inputs = [];
    for (const part of kind.parts) {
        const row = part.value;
        const tag = api.variantConstruction(part);
        if (tag === "FieldGroup") {
            inputs.push(row.source);
            for (const field of row.fields) {
                assert.deepEqual(field.install, kind.complete);
                assert.deepEqual(field.value.handoff, field.install);
                inputs.push(field.value);
            }
        } else {
            const input = tag === "Initializer" ? row.value : row.source;
            assert.deepEqual(input.handoff, row.install);
            inputs.push(input);
        }
    }
    return inputs;
}

export function checkHomes(api, body, proof) {
    let plan;
    const endings = new Map();
    function ends(key) {
        if (!endings.has(key.position)) {
            plan ??= api.textCleanup(body);
            endings.set(key.position, released(api, plan, key));
        }
        return endings.get(key.position);
    }
    for (const ref of proof.expressions) {
        const expression = api.textExpression(body, ref);
        const tag = api.variantExpression(expression.kind);
        if (tag !== "Construct" && tag !== "Interpolate") {
            continue;
        }
        const op = expression.kind.value;
        const inputs = tag === "Construct" ? elements(api, op) : op.parts;
        const transferred = new Set();
        const retained = new Set();
        if (tag === "Construct") {
            for (const part of op.parts) {
                if (api.variantConstruction(part) === "FieldGroup") {
                    retained.add(part.value.binding.position);
                }
            }
        }
        for (let i = 0; i < inputs.length; i++) {
            const current = inputs[i];
            const child = api.textExpression(body, current.expression);
            failed(api, child, key => {
                for (const binding of ends(key)) {
                    assert.ok(!transferred.has(binding), "ended an already handed-off input b" + binding);
                    if (tag === "Construct" && binding === op.receiver.position) {
                        assert.notDeepEqual(op.complete, current.handoff, "receiver ended before assembly");
                        if (i > 0) {
                            assert.notDeepEqual(
                                inputs[i - 1].handoff,
                                current.handoff,
                                "receiver ended before leading run",
                            );
                        }
                    }
                }
            });
            const next = inputs[i + 1];
            if (!next || next.handoff.phase !== current.handoff.phase) {
                for (let j = i; j >= 0 && inputs[j].handoff.phase === current.handoff.phase; j--) {
                    const home = inputs[j].save;
                    if (home && !retained.has(home.position)) {
                        transferred.add(home.position);
                    }
                }
            }
        }
    }
}

const beforeFailure = `
    import { drop } from "lang:classes";
    class Item {
        id: int32;
        constructor(id: int32) { this.id = id; }
        @drop end(this: mut<Item>): void {}
    }
    function fail(): int32 { throw new Error("n"); }
    function item(): Item { throw new Error("item"); }
    function text(): string { throw new Error("text"); }
`;

export function failureHomes(api) {
    for (const [declaration, home] of [
        ["const x = {first: new Item(1), second: fail()};", "part"],
        ["const x: {first: Item | null; second: int32} = {first: new Item(1), second: fail()};", "converted"],
        ["const x = {...{first: new Item(1)}, second: fail()};", "spread"],
        ["const x: Item[2] = [new Item(1), item()];", "part"],
        ["const x = [new Item(1), item()];", "part"],
        ["const x = [new Item(1), ...[new Item(2)], item()];", "receiver"],
        ["const x = text() + text();", "none"],
    ]) {
        const source = beforeFailure + "export function run(): void { " + declaration + " }";
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const expression = body.rows.expressions.find(({ kind }) => {
            const tag = api.variantExpression(kind);
            return (tag === "Construct" || tag === "Interpolate") && kind.value.parts.length >= 2;
        });
        const kind = expression.kind.value;
        const inputs = home === "none" ? kind.parts : elements(api, kind);
        // Unpacking consumes the spread source first. The projected field is the saved input.
        const first = home === "spread" ? kind.parts[0].value.fields[0].value : inputs[0];
        const last = inputs.at(-1);
        if (home === "receiver") {
            assert.ok(first.handoff.phase < last.handoff.phase);
        } else {
            assert.deepEqual(first.handoff, last.handoff, declaration);
            if (home !== "none") {
                assert.deepEqual(first.handoff, kind.complete);
                assert.ok(first.save);
            }
        }
        if (home === "converted") {
            assert.ok(first.convert.phase < first.handoff.phase);
        }
        if (home === "spread") {
            assert.ok(inputs[0].handoff.phase < first.handoff.phase);
            assert.deepEqual(first.save, kind.parts[0].value.parts[0]);
        }
        const expected = home === "none" ? [] : [home === "receiver" ? kind.receiver.position : first.save.position];
        const keys = [];
        failed(api, api.textExpression(body, last.expression), key => keys.push(key));
        assert.equal(keys.length, 1, declaration);
        for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
            assert.deepEqual([...released(api, plan, keys[0])], expected, declaration);
        }
    }
}

export function spreadConversions(api) {
    for (const source of ["p", '{ name: "a", nick: "b" }']) {
        const assembly = checked(api, {
            library: true,
            source: `
                type Q = { name: string, nick: string | null };
                export function run(): string {
                    const p = { name: "a", nick: "b" };
                    const q: Q = { ...${source} };
                    return q.nick ?? "-";
                }
            `,
        });
        const rows = api.entryStructure(assembly).expressions;
        const group = rows.map(row => row.kind.value.parts?.[0]?.value).find(part => part?.fields?.length === 2);
        const [name, nick] = group.fields;
        assert.equal(name.value.convert, null);
        assert.ok(nick.value.convert);
        assert.deepEqual(nick.value.convert.node, nick.install.node);
        assert.ok(nick.value.convert.phase < nick.install.phase);
        assert.equal(api.publicationIssue(assembly), null);
    }
}
