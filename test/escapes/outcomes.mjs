// Checks programs in pairs: one that has to be refused, and one that differs only in what makes it wrong.
import assert from "node:assert/strict";
import { current } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";

export function outcome(project) {
    const answer = current.check(projectOf(project));
    return answer.accepted ? "accepted" : answer.refused ? answer.refused.map(row => row.code) : JSON.stringify(answer);
}

// `right` is null if the language refuses the program with every value. The result is the number of pairs.
export function check(programs, project) {
    const failed = [];
    let count = 0;
    for (const { name, code, more = false, wrong, right } of programs) {
        count += 1;
        const first = outcome(project(wrong));
        // With `more` other findings can follow from the first one.
        const refused = Array.isArray(first) && first[0] === code && (more || first.length === 1);
        if (!refused) failed.push(`${name}: the wrong program is ${first}`);
        const second = right === null ? "accepted" : outcome(project(right));
        if (second !== "accepted") failed.push(`${name}: the right program is ${second}`);
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} programs`);
    return count;
}

// Two programs that differ only in something that must not count. Both are accepted, or both have findings of the same codes. A
// generic function can be refused in its `template` for a type that the pair does not have. Then it is left out.
// The result is the number of pairs, and of those that are accepted.
export function agree(programs, project, texts) {
    const failed = [];
    let count = 0, accepted = 0;
    for (const row of programs) {
        const [first, second] = texts(row).map(text => outcome(project(text, row)));
        const codes = found => Array.isArray(found) ? [...new Set(found)].sort().join() : found;
        if (codes(first) !== codes(second)) {
            if (Array.isArray(first) && row.template !== undefined && Array.isArray(outcome(project(row.template, row)))) continue;
            failed.push(`${row.name}: ${codes(first)} and ${codes(second)}`);
        }
        count += 1;
        if (first === "accepted") accepted += 1;
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} pairs`);
    return { count, accepted };
}
