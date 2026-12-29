import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { libraries } from "../../../../../tests/programs/comparisons/libraries.mjs";
import { compare } from "../../cases/comparison/compare.mjs";
import { build, outcomeOf } from "../../cases/current.mjs";
import { projectOf, readCases } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";
import { include, measure, summary, totals } from "./counts.mjs";
import { rejectDamaged } from "./damage.mjs";
import { checkTraversals } from "./traversal.mjs";

async function* corpus() {
    for (const { name, content } of await readCases()) {
        const project = projectOf(content);
        yield { name, project, check: outcome => assert.deepEqual(compare(project, content, outcome), [], name) };
    }
}

async function* comparisons() {
    for (const [name, load] of await libraries()) {
        const project = await load();
        yield { name, project, check: outcome => assert.equal(project.checkOutcome(outcome), null, name) };
    }
}

async function record(api, inputs, group, folder, context) {
    const totalsForGroup = totals();
    const cases = [];
    let accepted = 0;
    for await (const { name, project, check } of inputs) {
        try {
            const result = api.checkSource(build(api, project));
            const outcome = outcomeOf(api, result);
            check(outcome);
            if (outcome.accepted === undefined) {
                assert.equal(result.assembly, null);
                cases.push({ name, outcome: Object.keys(outcome)[0] });
                continue;
            }
            accepted++;
            assert.ok(result.assembly, "missing assembly");
            const measured = measure(api, result.assembly, project.library);
            if (project.library) {
                assert.equal(measured.selections, outcome.accepted.length, "library roots");
            }
            include(totalsForGroup, measured);
            cases.push({ name, outcome: "accepted", ...summary(measured) });
        } catch (cause) {
            throw new Error(name, { cause });
        }
    }
    const total = summary(totalsForGroup);
    assert.ok(total.selections > 0 && total.bodies >= total.selections, group);
    if (group === "corpus") {
        assert.ok(accepted > 1000, String(accepted));
    }
    const file = join(folder, group + ".json");
    await writeFile(file, JSON.stringify({ group, accepted, total, cases }, null, 2) + "\n");
    context.diagnostic(file + " " + JSON.stringify(total));
}

test("every admitted root publishes both cleanup projections in each reached domain", async context => {
    const api = await compileClient("test/program/bodies/coverage.tsonic.ts", { roots: ["src/index.ts"] });
    checkTraversals(api);
    rejectDamaged(api);
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(".temp/body-coverage-");
    await record(api, corpus(), "corpus", folder, context);
    await record(api, comparisons(), "libraries", folder, context);
});
