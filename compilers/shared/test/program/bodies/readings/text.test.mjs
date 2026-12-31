import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyText } from "./text.mjs";
import { account } from "../account.mjs";

// Small model of the public reads. Renumbering local rows cannot change a
// reading. Moving a failure, omitting an edge or changing its destination must.
function fixture(serial, base) {
    const owner = { serial };
    const id = position => ({ owner, position });
    const variant = (name, value = {}) => ({ tag: name, value });
    const root = id(base);
    const site = { instance: "fixture", source: "a.ts", start: 12, end: 15 };
    const point = { node: variant("StatementRef", root), phase: 0 };
    const next = { node: variant("StatementRef", id(base + 1)), phase: 0 };
    const row = {
        site,
        kind: variant("Sequence", { scope: id(0), children: [id(base + 1)], enter: point, fallthrough: next }),
        events: [
            {
                point,
                site,
                phase: variant("Enter"),
                reachable: true,
                outcomes: variant("Outcomes", {
                    completesReceiver: false,
                    conditionalReceiver: false,
                    completed: variant("ContinueHere", { next }),
                    failed: variant("Impossible"),
                    left: null,
                }),
                giveTo: null,
                check: null,
            },
        ],
    };
    const end = { site, kind: variant("ReturnValue", { value: null }), events: [] };
    const plan = { owner, entries: [], regions: [null], generals: [] };
    const body = {
        root,
        owner,
        bindings: [],
        form: variant("Ordinary"),
        id: variant("Instance", { position: 2 }),
        definition: { site, name: "f" },
        domain: variant("Host"),
        signature: { parameters: [], captures: [], implicit: [], receiver: null },
        number: 2,
        initial: null,
        cost: 2,
        taskLoss: null,
        canSuspend: false,
    };
    const reads = [];
    const api = {
        variantStart: value => value.tag,
        variantSuccess: value => value.tag,
        variantIndex: value => value.tag,
        textStatement(_, ref) {
            reads.push(ref.position);
            return [row, end][ref.position - base];
        },
        textBinding(_, index) {
            return body.bindings[index];
        },
        textCleanup() {
            return plan;
        },
        phaseName: p => p.tag,
    };
    for (const family of [
        "Statement",
        "Expression",
        "Root",
        "Part",
        "Construction",
        "Form",
        "Body",
        "Domain",
        "Occurrence",
        "Region",
        "Acquisition",
        "Contexts",
        "Outcome",
        "Arrival",
    ]) {
        api["variant" + family] = x => x.tag;
    }
    return { read: () => bodyText(api, body), body, row, plan, reads, point, id, end, api };
}

test("an arm's label points retain the owning statement and phase across renumbering", () => {
    function choice(base, phase) {
        const { row, id, point, read } = fixture(1, base);
        const arm = {
            keys: [],
            guard: null,
            body: id(base + 1),
            constants: [{ position: 2 }],
            labelPoints: [{ node: point.node, phase }],
        };
        row.kind = { tag: "Choose", value: { subject: null, arms: [arm], miss: null } };
        return read();
    }
    const expected = choice(0, 2);
    assert.equal(choice(40, 2), expected);
    assert.notEqual(choice(0, 1), expected);
});

function spread(serial, base) {
    const { read, id, api, body, end } = fixture(serial, base);
    const point = n => ({ node: { tag: "ExpressionRef", value: id(base + n) }, phase: 0 });
    const use = n => ({ expression: id(base + n), observe: { ...point(n), phase: 1 } });
    const root = { root: { tag: "BindingRef", value: id(0) }, acquire: point(2) };
    const field = { base: use(2), part: { tag: "Field", value: { position: 0 } }, acquire: point(1) };
    const group = { source: use(1), binding: id(1), fields: [], parts: [id(2), id(3)] };
    const construct = { parts: [{ tag: "FieldGroup", value: group }] };
    const expressions = [
        { tag: "Construct", value: construct },
        { tag: "Projection", value: field },
        { tag: "Read", value: root },
    ];
    body.bindings = ["root", "source", "a", "b"].map(name => ({ name }));
    end.kind.value.value = use(0);
    api.textExpression = (_, ref) => ({ kind: expressions[ref.position - base], events: [] });
    return { read, field, root, group };
}

test("body text retains each acquisition separately from observation and every replaced spread part", () => {
    const expected = spread(1, 0).read();
    assert.equal(spread(2, 33).read(), expected);
    const value = spread(1, 0);
    value.field.acquire.phase = 1;
    assert.notEqual(value.read(), expected);
    const absent = spread(1, 0);
    absent.root.acquire = null;
    assert.notEqual(absent.read(), expected);
    const missing = spread(1, 0);
    missing.group.parts.pop();
    assert.notEqual(missing.read(), expected);
    const reordered = spread(1, 0);
    reordered.group.parts.reverse();
    assert.notEqual(reordered.read(), expected);
    value.field.acquire.node.value.owner = { serial: 3 };
    assert.throws(value.read, /ExpressionRef/);
});

test("Account has the fixed 44-line source denominator", () => {
    assert.equal(account.trimEnd().split("\n").length, 44);
});

test("different incoming waits at the same finalizer remain distinct in a reading", () => {
    const { row, read, id } = fixture(1, 0);
    const value = { body: id(1), context: 0 };
    const transfer = { arrival: { tag: "FinalizeAt", value }, continuation: [] };
    row.events[0].outcomes.value.completed = { tag: "Path", value: { transfer } };
    const first = read();
    value.context = 1;
    assert.notEqual(read(), first);
});

test("body text follows each occurrence once, normalizes local references and preserves paths and ranges", () => {
    const a = fixture(4, 5);
    const expected = a.read();
    assert.deepEqual(a.reads, [5, 6]);
    assert.equal(fixture(7, 21).read(), expected);
    const moved = fixture(4, 5);
    moved.row.events[0].outcomes.value.completed.value.next = moved.point;
    assert.notEqual(moved.read(), expected);
    const possible = fixture(4, 5);
    possible.row.events[0].outcomes.value.failed = null;
    assert.notEqual(possible.read(), expected);
    const complete = fixture(4, 5);
    complete.row.events[0].outcomes.value.completesReceiver = true;
    assert.notEqual(complete.read(), expected);
    const unconditional = complete.read();
    complete.row.events[0].outcomes.value.conditionalReceiver = true;
    assert.notEqual(complete.read(), unconditional);
    const range = fixture(4, 5);
    range.row.site.end += 1;
    assert.notEqual(range.read(), expected);
    const changed = fixture(4, 5);
    changed.plan.regions[0] = {
        scope: changed.row.kind.value.scope,
        enter: changed.point,
        initial: [],
        form: { tag: "Ordered", value: { ends: [] } },
    };
    assert.notEqual(changed.read(), expected);
});

test("a NoWork entry still records the sampled flags and transfer writes in order", () => {
    function reading(serial, base) {
        const { read, row, plan, id } = fixture(serial, base);
        const scope = row.kind.value.scope;
        const guard = { scope, position: 0 };
        const other = { scope, position: 1 };
        const key = id(0);
        const entry = {
            key,
            scope,
            sample: [guard],
            changes: [
                { guard, value: true, unless: null },
                { guard: other, value: false, unless: guard },
            ],
            start: { tag: "NoWork", value: {} },
            success: { tag: "Arrive", value: {} },
            onFailure: null,
            failure: null,
            install: null,
        };
        plan.regions[0] = {
            scope,
            enter: row.kind.value.enter,
            initial: [
                { guard, value: false },
                { guard: other, value: true },
            ],
            form: { tag: "Ordered", value: { ends: [{ condition: guard }, { condition: other }] } },
        };
        plan.entries.push(entry);
        row.events[0].outcomes.value.completed = { tag: "Path", value: { transfer: { entry: key, crossed: [] } } };
        const expected = read();
        plan.regions[0].enter = null;
        assert.notEqual(read(), expected);
        plan.regions[0].enter = row.kind.value.enter;
        entry.sample = [];
        assert.notEqual(read(), expected);
        entry.sample = [guard];
        entry.changes[1].unless = null;
        assert.notEqual(read(), expected);
        entry.changes[1].unless = guard;
        entry.changes.reverse();
        assert.notEqual(read(), expected);
        entry.changes = [];
        assert.notEqual(read(), expected);
        return expected;
    }
    assert.equal(reading(4, 5), reading(7, 21));
});

test("an install distinguishes its computed result, a saved binding and a constant", () => {
    function reading(serial, base) {
        const { read, id, point, plan, body } = fixture(serial, base);
        body.bindings.push({ name: "saved" });
        const install = { source: null, at: point };
        plan.entries.push({ key: id(0), install });
        const computed = read();
        install.source = { tag: "BindingRef", value: id(0) };
        const saved = read();
        install.source = { tag: "Constant", value: { position: 0 } };
        const constant = read();
        assert.equal(new Set([computed, saved, constant]).size, 3);
        return [computed, saved, constant];
    }
    assert.deepEqual(reading(4, 5), reading(7, 21));
});

test("a stale child and an unclassified union both invalidate text", () => {
    const foreign = fixture(7, 0);
    foreign.row.kind.value.children[0].owner = { serial: 4 };
    assert.throws(foreign.read, /StatementRef/);
    const extra = fixture(7, 0);
    extra.row.unseen = { tag: 9, value: {} };
    assert.throws(extra.read, /Unclassified union/);
});

test("cleanup intervals and pattern transfers use occurrence and binding names", () => {
    function reading(serial, base) {
        const { read, plan, row, point, body, id, end } = fixture(serial, base);
        const scope = row.kind.value.scope;
        const acquired = { tag: "Point", value: point };
        const active = { activeFrom: acquired };
        plan.regions[0] = { scope, enter: point, initial: [], form: { tag: "Ordered", value: { ends: [active] } } };
        body.bindings.push({ name: "temporary" }, { name: "destination" });
        const delivery = { staged: id(0), binding: id(1), acquire: point };
        end.kind = { tag: "PatternCheck", value: { delivery } };
        const text = read();
        active.activeFrom = null;
        assert.notEqual(read(), text);
        const absent = read();
        active.activeFrom = { tag: "Enter", value: {} };
        assert.notEqual(read(), absent);
        assert.notEqual(read(), text);
        active.activeFrom = acquired;
        delivery.binding = delivery.staged;
        assert.notEqual(read(), text);
        return text;
    }
    assert.equal(reading(5, 20), reading(12, 77));
});
