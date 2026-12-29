// Checks programs in pairs: one that has to be refused, and one that differs only in what makes it wrong.
import assert from "node:assert/strict";
import { current } from "../cases/current.mjs";
import { projectOf } from "../cases/read.mjs";

export function outcome(project) {
    const answer = current.check(projectOf(project));
    return answer.accepted ? "accepted" : answer.refused ? answer.refused.map(row => row.code) : JSON.stringify(answer);
}

// A pair of two valid programs names the extra control explicitly. Otherwise
// `right` can be null when no value makes the first program valid.
export function check(programs, project) {
    const failed = [];
    let count = 0;
    for (const { name, code, more = false, wrong, right, control } of programs) {
        count += 1;
        if (control !== undefined) {
            assert.equal(wrong, undefined);
            assert.equal(code, undefined);
            const first = outcome(project(control));
            if (first !== "accepted") {
                failed.push(`${name}: the control is ${first}`);
            }
        } else {
            const first = outcome(project(wrong));
            // With `more` other findings can follow from the first one.
            const refused = Array.isArray(first) && first[0] === code && (more || first.length === 1);
            if (!refused) {
                failed.push(`${name}: the wrong program is ${first}`);
            }
        }
        const second = right === null ? "accepted" : outcome(project(right));
        if (second !== "accepted") {
            failed.push(`${name}: the right program is ${second}`);
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} programs`);
    return count;
}

// Two programs that differ only in something that must not count. Both are accepted, or both have findings of the same codes. A
// generic function can be refused in its `template` for a type that the pair does not have. Then it is left out.
// The result is the number of pairs, and of those that are accepted.
export function agree(programs, project, texts) {
    const failed = [];
    let count = 0,
        accepted = 0;
    for (const row of programs) {
        const [first, second] = texts(row).map(text => outcome(project(text, row)));
        const codes = found => (Array.isArray(found) ? [...new Set(found)].sort().join() : found);
        if (codes(first) !== codes(second)) {
            if (
                Array.isArray(first) &&
                row.template !== undefined &&
                Array.isArray(outcome(project(row.template, row)))
            ) {
                continue;
            }
            failed.push(`${row.name}: ${codes(first)} and ${codes(second)}`);
        }
        count += 1;
        if (first === "accepted") {
            accepted += 1;
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} pairs`);
    return { count, accepted };
}

// Checks programs in three forms: with a class, with a type parameter in its place, and with an instance that has this class. All
// have the same findings, and those with something wrong in them have one.
export function compare(programs, project) {
    const failed = [];
    let count = 0;
    for (const { name, wrong, closed, open, instance } of programs) {
        count += 1;
        const first = outcome(project(closed));
        if (wrong ? !Array.isArray(first) || first.length !== 1 : first !== "accepted") {
            failed.push(`${name}: with a class it is ${first}`);
        }
        for (const [form, source] of [
            ["open", open],
            ["instance", instance],
        ]) {
            const other = outcome(project(source));
            if (String(other) !== String(first)) {
                failed.push(`${name}: ${form} is ${other}, with a class it is ${first}`);
            }
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} programs`);
    return count;
}

// Checks programs in pairs: one with a slot for two values, and one in which each value has a name. What is refused with names is refused
// with the slot. With `exact` the slot has one value, and both programs have the same outcome. The result is the number of pairs and
// that of the refused ones among those with names.
export function cover(programs, project) {
    const failed = [];
    let count = 0,
        refused = 0;
    for (const { name, exact, slot, named, refused: expected } of programs) {
        count += 1;
        const first = outcome(project(slot)),
            second = outcome(project(named));
        if (
            (typeof first === "string" && first !== "accepted") ||
            (typeof second === "string" && second !== "accepted")
        ) {
            failed.push(`${name}: ${first} / ${second}`);
            continue;
        }
        if ((second !== "accepted") !== expected) {
            failed.push(`${name}: names give ${second}, expected refusal ${expected}`);
        }
        if (second !== "accepted") {
            refused += 1;
        }
        const right = exact
            ? String(first) === String(second)
            : second === "accepted" || second.every(code => first.includes(code));
        if (!right) {
            failed.push(`${name}: with a slot it is ${first}, with names it is ${second}`);
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} programs`);
    return [count, refused];
}

// Checks programs one by one. A wrong one is refused with some of these codes and no other, and a right one is accepted. The result is the
// number of right ones and that of wrong ones.
export function decide(programs, project, codes) {
    const failed = [],
        count = [0, 0];
    for (const { name, source, wrong } of programs) {
        count[wrong ? 1 : 0] += 1;
        const found = outcome(project(source));
        const fits = wrong ? Array.isArray(found) && found.every(code => codes.includes(code)) : found === "accepted";
        if (!fits) {
            failed.push(`${name}: it is ${found}, and it is ${wrong ? "wrong" : "right"}`);
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count[0] + count[1]} programs`);
    return count;
}

// Each program in several texts that mean the same. All are accepted, or all have the same findings with the same words. `finding` is
// the beginning of the first one, or null. The result is the number of programs, and of those that are accepted.
export function repeat(programs, project) {
    const failed = [];
    let count = 0,
        accepted = 0;
    for (const row of programs) {
        count += 1;
        const answers = row.texts.map(text => current.check(projectOf(project(text))));
        const said = answers.map(answer =>
            answer.accepted
                ? "accepted"
                : answer.refused
                  ? answer.refused.map(found => `${found.code} ${found.reason}`).join()
                  : JSON.stringify(answer),
        );
        if (new Set(said).size !== 1) {
            failed.push(`${row.name}: ${said.join(" and ")}`);
        } else if (!said[0].startsWith(row.finding ?? "accepted")) {
            failed.push(`${row.name}: ${said[0]}`);
        }
        if (row.finding === null) {
            accepted += 1;
        }
    }
    assert.deepEqual(failed.slice(0, 20), [], `${failed.length} of ${count} programs`);
    return { count, accepted };
}
