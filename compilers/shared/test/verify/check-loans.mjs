import assert from "node:assert/strict";
import { build, compileChecker } from "./bodies.mjs";
import { describeLoans } from "./loan-bodies.mjs";

// Checks a body with loans with the compiled client.
const most = 0xffff_ffff;
export const text = " ".repeat(20000);
export let client, types, effects;
// Each test file calls this before its tests.
export async function start() {
    client = await compileChecker();
    types = describeLoans(client);
    const summaries = client.createSummaries(30, types);
    for (let i = 0; i < 40; i += 1) {
        client.declare(summaries, true, false);
    }
    effects = client.solveAll(summaries);
}

// An operation is its number, the closing brace of a scope is `}` and its operation, a slot is `s`, the function is `f`.
function label(position) {
    if (position === most) {
        return "nowhere";
    }
    if (position < 5000) {
        return String(position);
    }
    if (position < 10000) {
        return "}" + (position - 5000);
    }
    return position === 18000 ? "f" : position < 15000 ? "s" + (position - 10000) : "t" + (position - 15000);
}
export const findings = answer =>
    Array.from({ length: client.findings(answer) }, (_, i) =>
        [client.codeAt(answer, i), label(client.foundAt(answer, i)), label(client.declaredAt(answer, i))].join(" "),
    ).sort();
export const answered = (body, role = "", work = most) =>
    client.check(build(client, types, body), effects, client.answersFor(text, types, role), work);
export const check = (body, role = "", work = most) => {
    const answer = answered(body, role, work);
    assert.equal(client.accepted(answer), client.findings(answer) === 0 && !client.stopped(answer));
    return client.stopped(answer) ? "stopped" : findings(answer);
};
