import assert from "node:assert/strict";
import { before, test } from "node:test";
import { each, random } from "../bodies.mjs";
import { answered, findings, start } from "../check-loans.mjs";
import { generateLoans } from "../loan-bodies.mjs";
import { lendings, TooManyPaths } from "../loan-runs.mjs";

before(start);

function missing(body, paths, found) {
    if (paths.length === 0) {
        return;
    }
    const operations = [];
    each(body.operations, row => {
        operations[row.id] = row;
    });
    const has = new Set(found.map(item => item.split(" ").slice(0, 2).join(" ")));
    const refused = new Set(found.map(item => Number(item.split(" ")[1])));
    // A hook reports once per owner, even if several exits require the same cleanup.
    const owners = new Set();
    for (const item of found) {
        const [code, site, name] = item.split(" ");
        if (
            code === "LOAN02" &&
            (site.startsWith("}") || ["return", "throw", "break"].includes(operations[site]?.kind))
        ) {
            owners.add(name);
        }
    }
    const reported = cause => {
        if ("origin" in cause) {
            // An already broken destination cannot accept a value on any path.
            return (
                has.has("ORIGIN02 " + cause.origin) ||
                cause.parents.some(slot => found.includes("LOAN02 " + cause.at + " s" + slot))
            );
        }
        if ("sibling" in cause) {
            return has.has("LOAN02 " + cause.sibling);
        }
        if ("owner" in cause && owners.has("s" + cause.owner)) {
            return true;
        }
        if (has.has("LOAN02 " + cause.use) || has.has("ACCESS03 " + cause.kills)) {
            return true;
        }
        // A conflict between arguments names the later one with the earlier one related.
        return found.includes("ACCESS03 " + cause.use + " " + cause.kills);
    };
    // A refused producer supplies no loan. Check earlier fills along this path,
    // including fills on earlier trips around a loop.
    for (const { causes, fills } of paths) {
        if (!causes.some(reported) && !fills.some(([, id]) => refused.has(id))) {
            return causes;
        }
    }
}

test("only a refusal on the path can account for an absent loan from an earlier iteration", () => {
    const body = { operations: [] },
        causes = [{ kills: 2, use: "3", root: 1 }];
    const paths = [{ causes, fills: [[1, 5]] }];
    assert.equal(missing(body, paths, ["LOAN02 5 s1"]), undefined);
    assert.deepEqual(missing(body, paths, ["LOAN02 1 s1"]), causes);
    assert.deepEqual(missing(body, paths, []), causes);
});

test("a broken destination must name an actual parent before it precludes origin checking", () => {
    const body = { operations: [] },
        causes = [{ origin: 6, at: 7, parents: [1, 4] }];
    const paths = [{ causes, fills: [] }];
    assert.equal(missing(body, paths, ["LOAN02 7 s1"]), undefined);
    assert.deepEqual(missing(body, paths, ["LOAN02 7 s2"]), causes);
    assert.deepEqual(missing(body, paths, ["LOAN02 8 s1"]), causes);
});

// A concrete loan can die even when a different field is still usable.
// Enumerate candidate boundaries directly on the executed paths. One static
// field read must see the same boundary on every visit. A whole pin still
// needs the aggregate, so no preceding event of that installation works.
function impossibleCuts(body, most) {
    const reads = new Map(),
        pins = new Map();
    lendings(body, most, true, ([root, field], history) => {
        const row = history.at(-1).row;
        if (body.slots[root].kind !== "local") {
            return;
        }
        if (row.kind === "pin" && field === undefined) {
            const blocked = pins.get(root) ?? new Set();
            for (const { row: step } of history) {
                blocked.add(step.id);
            }
            pins.set(root, blocked);
        }
        if (typeof field !== "number") {
            return;
        }
        const prior = reads.get(row.id);
        const candidates = new Set();
        const causes = prior?.causes ?? new Set();
        const broken = history.flatMap(step => step.broken).filter(entry => entry.root === root);
        for (const { row: step } of history) {
            if (!prior || prior.candidates.has(step.id)) {
                candidates.add(step.id);
            }
            if (broken.some(b => b.field !== field && b.at === step.id)) {
                causes.add(step.id);
                break;
            }
        }
        reads.set(row.id, { root, candidates, causes });
    });
    const impossible = new Set();
    for (const [use, { root, candidates, causes }] of reads) {
        if ([...candidates].some(id => !pins.get(root)?.has(id))) {
            continue;
        }
        for (const conflict of causes) {
            impossible.add("LOAN02 " + conflict + " " + use);
        }
    }
    return impossible;
}

// Loops with splits have many paths, so these bodies have a smaller bound for them.
function compare(guarded, splitting = false, most = splitting ? 200 : 4000) {
    const counts = { bodies: 0, accepted: 0, refused: 0, exact: 0, skipped: 0 },
        missedPaths = [],
        extra = [];
    for (let seed = 1; seed <= (splitting ? 2500 : 6000); seed += 1) {
        const body = generateLoans(random(seed), guarded, splitting);
        const found = findings(answered(body));
        let real, ruled;
        try {
            real = lendings(body, most);
            // The rule for a pin refuses more than the runs alone.
            ruled = lendings(body, most, true);
        } catch (error) {
            if (!(error instanceof TooManyPaths)) {
                throw new Error("seed " + seed, { cause: error });
            }
            counts.skipped += 1;
            continue;
        }
        const other = found.filter(item => !/^(ACCESS03|LOAN02|ORIGIN02)/.test(item));
        counts.bodies += 1;
        counts[found.length === 0 ? "accepted" : "refused"] += 1;
        const missed = missing(body, real.paths, found);
        if (missed) {
            missedPaths.push({ seed, missed, found });
        }
        if (other.length !== 0 || real.ambiguous) {
            continue;
        }
        counts.exact += 1;
        if (found.length !== 0 && ruled.finds.length === 0) {
            const blocked = impossibleCuts(body, most);
            const unexplained = found.filter(finding => !blocked.has(finding));
            if (unexplained.length) {
                extra.push({ seed, extra: unexplained });
            }
        }
    }
    assert.deepEqual(missedPaths.slice(0, 6), [], missedPaths.length + " missed paths");
    assert.deepEqual(extra.slice(0, 6), [], extra.length + " extra refusals");
}

test("random bodies have the findings that real loans give", () => compare(false));

test("random bodies with protected regions do too", () => compare(true));

test("random bodies that split arrays do too, also in loops and with halves that objects keep", () =>
    compare(false, true));
