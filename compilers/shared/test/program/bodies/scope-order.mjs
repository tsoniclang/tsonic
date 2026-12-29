import assert from "node:assert/strict";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { fileClass } from "./damage.mjs";
import { execution } from "./execution.mjs";

const visit =
    fileClass +
    `
    export function visit(n: int32): int32 {
        const file = new File(n);
        return file.n;
    }
`;

function checked(api) {
    const project = projectOf({ library: true, source: visit, boundary: true, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    return result.assembly;
}

export function compareScope(api, n) {
    const assembly = checked(api);
    const expected =
        n === 2
            ? { log: ["end file", "pending", "started", "offer 1", "end items"], result: { raised: "close" } }
            : { log: ["end file"], result: { returned: n } };
    const entry = assembly.program.rows.entries.rows.find(row => row.name === "visit").instance;
    function visit(selection) {
        const log = [];
        const result = execution(api, assembly, selection).call(entry, [n], undefined, log);
        return { log, result };
    }
    const verified = visit(null);
    assert.deepEqual(verified, expected, "verified scope exit");
    const selection = api.textSelection(assembly, "visit");
    const selected = visit(selection);
    assert.deepEqual(selected, expected, "selected scope exit");
}

// Keep the verified return, work and failure answer. Move only its link
// to an otherwise inert phase on the same statement.
export function rejectHiddenEnd(api) {
    const assembly = checked(api);
    assert.equal(api.publicationIssue(assembly), null);
    const facts = api.entryCode(assembly).facts;
    const rows = api.entryStructure(assembly);
    const starts = facts.starts.rows.flatMap((start, i) => {
        const site = start.site.value;
        if (site.way?.label !== "left") {
            return [];
        }
        const route = facts.answers.facts[i].value.route;
        if (!route) {
            return [];
        }
        const first = facts.routes.rows[route.position].first;
        if (!first || !facts.actions.rows[first.position].work.value.step) {
            return [];
        }
        return [site.operation.position];
    });
    assert.equal(starts.length, 1);
    const link = rows.links[starts[0]];
    const point = link.point;
    assert.equal(api.variantOccurrence(point.node), "StatementRef");
    const phases = rows.statements[point.node.value.position].site.phases;
    assert.equal(api.phaseName(phases[point.phase]), "Leave");
    const hidden = phases.findIndex(phase => api.phaseName(phase) === "ProofOnly");
    assert.ok(hidden >= 0);
    rows.links[starts[0]] = { ...link, point: { ...point, phase: hidden } };
    const issue = api.publicationIssue(assembly);
    assert.ok(issue?.site, "published an end on an unnamed phase");
    assert.ok(issue.reason.length > 0);
}
