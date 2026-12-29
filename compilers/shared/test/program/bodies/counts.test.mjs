import assert from "node:assert/strict";
import { test } from "node:test";
import { include, measure, summary, totals } from "./counts.mjs";

function body(stamp, device = false) {
    const { none, all } = totals();
    Object.assign(none, { empty: 2, ordered: 1, general: 1, branching: 1, replacements: 3 });
    Object.assign(all, { empty: 1, ordered: 2, general: 1, fallible: 1, releases: 1, replacements: 3 });
    return { number: 2, device, stamp, scopes: 4, projections: { none, all } };
}

test("percentages exclude empty scopes and local stores and keep the two projections separate", () => {
    const total = totals();
    const application = {
        libraryEntries: () => null,
        readings(_, entry) {
            assert.equal(entry, null);
            return [body(0), body(1, true)];
        },
    };
    const roots = [];
    const library = {
        libraryEntries: () => 2,
        readings(_, entry) {
            roots.push(entry);
            return [body(entry)];
        },
    };
    include(total, measure(application, {}, false));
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
    const run = readings => measure({ libraryEntries: () => 2, readings }, {}, true);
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
