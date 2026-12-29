import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

let trace, size;
before(async () => {
    const client = await compileClient("test/verify/cleanup/arrival.tsonic.ts");
    trace = client.arrivalTrace;
    size = client.planSize;
});

test("incomplete construction ends present fields in reverse acquisition order", () => {
    // The ranks name occupants of a, b, c and d. A zero is a vacant position.
    assert.equal(trace(1, 2, 0, 0), 21);
    assert.equal(trace(2, 1, 0, 0), 12);
    assert.equal(trace(3, 2, 0, 0), 12); // remove a, then fill the vacant a
    assert.equal(trace(0, 3, 1, 2), 243);
    assert.equal(trace(0, 0, 0, 0), 0);
    assert.equal(trace(4, 1, 3, 2), 1342);
});

test("every permutation and subset consumes each winner once", () => {
    function visit(arrivals, ranks) {
        const ends = arrivals.toReversed().reduce((n, field) => n * 10 + field, 0);
        assert.equal(trace(...ranks), ends, "arrivals " + arrivals);
        for (let i = 0; i < 4; i++) {
            if (ranks[i]) {
                continue;
            }
            visit([...arrivals, i + 1], ranks.with(i, arrivals.length + 1));
        }
    }
    visit([], [0, 0, 0, 0]);
});

test("fixed order has no selection, variable order shares the round", () => {
    assert.equal(size(2, true), 3); // two guarded owners and one comparison
    for (const width of [2, 4, 12, 30]) {
        assert.equal(size(width, false), width);
        assert.ok(size(width, true) <= 2 * width * width + width);
    }
});
