import assert from "node:assert/strict";
import { before, test } from "node:test";
import { random } from "./bodies.mjs";
import { answered, findings, start } from "./check-loans.mjs";
import { generateLoans } from "./loan-bodies.mjs";
import { lendings, TooManyPaths } from "./loan-runs.mjs";

before(start);

// Loops with splits have many paths, so these bodies have a smaller bound for them.
function compare(guarded, splitting = false, most = splitting ? 200 : 4000) {
    const counts = { bodies: 0, accepted: 0, refused: 0, exact: 0, skipped: 0 }, wrong = [];
    for (let seed = 1; seed <= (splitting ? 2500 : 6000); seed += 1) {
        const body = generateLoans(random(seed), guarded, splitting);
        const found = findings(answered(body));
        let real, ruled;
        try {
            real = lendings(body, false, most);
            // The rule for a split refuses more than the runs alone.
            ruled = splitting ? lendings(body, true, most) : real;
        } catch (error) {
            if (!(error instanceof TooManyPaths)) throw new Error("seed " + seed, { cause: error });
            counts.skipped += 1;
            continue;
        }
        const has = new Set(found.map(item => item.split(" ").slice(0, 2).join(" ")));
        const other = found.filter(item => !/^(ACCESS03|LOAN02|ORIGIN02)/.test(item));
        counts.bodies += 1;
        counts[found.length === 0 ? "accepted" : "refused"] += 1;
        const missed = real.finds.filter(causes => !causes.some(cause => "origin" in cause ? has.has("ORIGIN02 " + cause.origin)
            : has.has("LOAN02 " + cause.use) || has.has("ACCESS03 " + cause.kills)));
        // A refused operation gives no loans, also on the paths on which it was right. So something later can be missing.
        const first = Math.min(...found.map(item => Number(item.split(" ")[1].replace("}", ""))));
        const late = causes => causes.every(cause => first <= ("origin" in cause ? cause.at : Math.max(cause.kills, Number(cause.use.replace("}", "")))));
        if (missed.some(causes => !late(causes))) wrong.push({ seed, missed: missed.find(causes => !late(causes)), found });
        if (other.length !== 0 || real.ambiguous) continue;
        counts.exact += 1;
        if (found.length !== 0 && ruled.finds.length === 0) wrong.push({ seed, extra: found });
    }
    assert.deepEqual(wrong.slice(0, 6), [], wrong.length + " bodies differ");
}

test("random bodies have the findings that real loans give", () => compare(false));

test("random bodies with protected regions do too", () => compare(true));

test("random bodies that split arrays do too, also in loops and with halves that objects keep", () => compare(false, true));
