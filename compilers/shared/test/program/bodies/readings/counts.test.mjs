import assert from "node:assert/strict";
import { test } from "node:test";
import { include, measure, summary, totals } from "./counts.mjs";
import { checkAccess } from "./access.mjs";

const client = {
    readingSelection: (_, root) => root,
    readingBody: () => ({ initial: null }),
    textCleanup: () => "none",
    textFullCleanup: () => "all",
    openEmission: (body, projection) => ({ body, projection }),
    checkEmission: record => assert.ok(record.projection === "none" || record.projection === "all"),
};

test("every read keeps its own proof access and a background handoff keeps its task", () => {
    const owner = { serial: 1 };
    const id = position => ({ owner, position });
    const use = (position, access) => ({ expression: id(position), access, observe: {}, handoff: {} });
    const names = ["Lend", "CopyValue", "MoveValue", "SelectOnly"];
    const inputs = names.map((name, i) => use(i, name));
    const proof = {
        statements: [id(0)],
        literals: [],
        expressions: Array.from({ length: 6 }, (_, i) => id(i)),
        loads: names.map((access, expression) => ({ expression, statement: true, parent: 0, access })),
        starts: [{ expression: 5, task: 4, background: true }],
    };
    const expressions = names.map((_, i) => ({ tag: i === 1 ? "Projection" : "Read", value: {} }));
    const task = { tag: "Call", value: {} };
    const start = { tag: "Start", value: { background: true, task: use(4, "MoveValue") } };
    expressions.push(task, start);
    const api = {
        textStatement: () => ({ kind: { value: { inputs } } }),
        textExpression: (_, ref) => ({ kind: expressions[ref.position] }),
        variantExpression: kind => kind.tag,
        variantAccess: access => access,
    };
    const check = () => checkAccess(api, { owner }, proof);
    check();
    const first = expressions[0];
    expressions[0] = { tag: "Literal", value: { constant: { position: 9 } } };
    assert.throws(check, /changed read/);
    proof.literals.push({ expression: 0, constant: 9 });
    check();
    expressions[0].value.constant.position = 8;
    assert.throws(check, /changed device literal/);
    proof.literals.pop();
    expressions[0] = first;
    for (const [index, original] of names.entries()) {
        for (const wrong of names.filter(name => name !== original)) {
            inputs[index].access = wrong;
            assert.throws(check, /read access/);
        }
        inputs[index].access = original;
    }
    const last = inputs.pop();
    assert.throws(check, /missing published read/);
    inputs.push(last);
    expressions[5] = task;
    assert.throws(check, /changed start/);
    expressions[5] = start;
    start.value.background = false;
    assert.throws(check, /background transfer/);
    proof.starts[0].background = false;
    check();
    start.value.background = true;
    assert.throws(check, /background transfer/);
    proof.starts[0].background = true;
    start.value.task.expression = id(3);
    assert.throws(check, /changed task/);
});

function body(stamp, device = false) {
    const { none, all } = totals();
    Object.assign(none, { empty: 2, ordered: 1, general: 1, branching: 1, replacements: 3 });
    Object.assign(all, { empty: 1, ordered: 2, general: 1, fallible: 1, releases: 1, replacements: 3 });
    const proof = { statements: [], expressions: [], loads: [], starts: [], literals: [] };
    return { number: 2, device, stamp, scopes: 4, projections: { none, all }, proof };
}

test("percentages exclude empty scopes and local stores and keep the two projections separate", () => {
    const total = totals();
    const checked = [];
    const application = {
        ...client,
        checkEmission: record => checked.push(record.projection),
        libraryEntries: () => null,
        readings(_, entry) {
            assert.equal(entry, null);
            return [body(0), body(1, true)];
        },
    };
    const roots = [];
    const library = {
        ...client,
        libraryEntries: () => 2,
        readings(_, entry) {
            roots.push(entry);
            return [body(entry)];
        },
    };
    include(total, measure(application, {}, false));
    assert.deepEqual(checked, ["none", "all", "none", "all"]);
    include(total, measure(library, {}, true));
    assert.deepEqual(roots, [0, 1]);
    const result = summary(total);
    assert.equal(result.selections, 3);
    assert.equal(result.bodies, 4);
    assert.equal(result.host, 3);
    assert.equal(result.device, 1);
    assert.equal(result.none.orderedPercent, 50);
    assert.equal(result.all.orderedPercent, 200 / 3);
    assert.equal(result.none.replacements, 12);
    assert.equal(result.all.releases, 4);
    assert.equal(result.none.branching, 4);
    assert.equal(result.all.fallible, 4);
});

test("declaration-only inputs remain visible without a fabricated root or percentage", () => {
    const empty = measure({ libraryEntries: () => 0 }, {}, true);
    assert.equal(empty.selections, 0);
    assert.ok(!("orderedPercent" in summary(empty).none));
    assert.ok(!("orderedPercent" in summary(empty).all));
});

test("missing or repeated bodies, stale stamps and inconsistent projections fail the measurement", () => {
    const run = readings => measure({ ...client, libraryEntries: () => 2, readings }, {}, true);
    assert.throws(() => run(() => []), /empty selection/);
    assert.throws(() => run(() => [body(1), body(2)]), /repeated body/);
    assert.throws(() => run(() => [body(1)]), /reused body stamp/);
    for (const [field, error] of [
        ["empty", /scope coverage/],
        ["branching", /general plan evidence/],
        ["releases", /storage omitted/],
        ["replacements", /lost local replacement/],
    ]) {
        const damaged = body(0);
        damaged.projections.none[field]++;
        assert.throws(() => run(() => [damaged]), error);
    }
});
