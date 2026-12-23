// Values with a loan of a local that try to outlive it, by every way that the language has. Each program has a twin that differs
// only in the value, which has no loan there.
import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";
import { programs as waysIn } from "./ways-in.mjs";
import { programs as waysOut } from "./ways-out.mjs";

function outcome(text) {
    const answer = current.check(projectOf({ source: text, library: true }));
    return answer.accepted ? "accepted" : answer.refused ? answer.refused.map(row => row.code).join(" ") : JSON.stringify(answer);
}

function run(programs) {
    const wrong = [];
    let count = 0;
    for (const { name, lent, free, code = "ORIGIN02" } of programs) {
        count += 1;
        const first = outcome(lent);
        if (first !== code) wrong.push(`${name}: with a loan ${first}`);
        const second = free === null ? "accepted" : outcome(free);
        if (second !== "accepted") wrong.push(`${name}: without a loan ${second}`);
    }
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} of ${count} programs`);
    return count;
}

test("no way into an object that stays lets a loan of a local in", () => { assert.equal(run(waysIn()), 1848); });
test("no container takes a loan of a local out of its function", () => { assert.equal(run(waysOut()), 2295); });
