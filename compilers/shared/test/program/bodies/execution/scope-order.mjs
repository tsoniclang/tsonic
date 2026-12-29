import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";
import { fileClass } from "../damage.mjs";
import { execution } from "./execution.mjs";

const visit =
    fileClass +
    `
    export function visit(n: int32): int32 {
        const file = new File(n);
        return file.n;
    }
`;

function checked(api, source = visit) {
    const project = projectOf({ library: true, source, boundary: true, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    return result.assembly;
}

const conditional = `
    import { record } from "./boundary";
    class File {
        number: int32;
        constructor(number: int32) { this.number = number; }
        @drop close(this: mut<File>): void { record(this.number); }
    }
    export function discard(it: owned<File>): void {}
    function take(early: boolean, close: boolean): File | null {
        const guard = new File(1);
        const item = new File(2);
        if (close) discard(move(guard));
        if (early) return null;
        return move(item);
    }
    export function choose(early: boolean, close: boolean): void {
        const item = take(early, close);
        if (item !== null) record(item.number + 10);
    }
`;

export function compareConditionalEnd(api) {
    const assembly = checked(api, conditional);
    const entry = assembly.program.rows.entries.rows.find(row => row.name === "choose").instance;
    const proof = execution(api, assembly, null);
    const selected = execution(api, assembly, api.textSelection(assembly, "choose"));
    for (const [early, close, expected] of [
        [true, false, [2, 1]],
        [true, true, [1, 2]],
        [false, false, [1, 12, 2]],
        [false, true, [1, 12, 2]],
    ]) {
        for (const reader of [proof, selected]) {
            const log = [];
            const result = reader.call(entry, [early, close], undefined, log);
            assert.deepEqual(result, { returned: undefined });
            const name = reader === proof ? "verified" : "selected";
            assert.deepEqual(
                log.filter(x => typeof x === "number"),
                expected,
                name + " choose(" + early + ", " + close + ")",
            );
        }
    }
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
