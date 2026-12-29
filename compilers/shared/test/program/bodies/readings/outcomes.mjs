import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";

export const signals = ["completed", "failed", "left", "yes", "no", "exhausted", "closed", "replacement"];

// Start only at selected operations and their uses. Walking events or
// their transfers would let an unnamed event supply its own point.
function visitPoints(value, visit) {
    if (!value || typeof value !== "object") {
        return;
    }
    if ("node" in value && typeof value.phase === "number") {
        visit(value);
        return;
    }
    for (const [field, child] of Object.entries(value)) {
        // An ordinary comparison must work without the native label shortcut.
        if (field !== "labelPoints") {
            visitPoints(child, visit);
        }
    }
}

export function checkNamedOutcomes(api, body, proof) {
    const statements = proof.statements.map(id => api.textStatement(body, id));
    const expressions = proof.expressions.map(id => api.textExpression(body, id));
    const named = new Set();
    function collect({ node, phase }) {
        assert.equal(node.value.owner.serial, body.owner.serial, "foreign operation point");
        const rows = api.variantOccurrence(node) === "StatementRef" ? statements : expressions;
        const event = rows[node.value.position].events[phase];
        assert.ok(event, "missing operation event");
        if (event.reachable) {
            named.add(event);
        }
    }
    visitPoints(body.initial, collect);
    for (const row of [...statements, ...expressions]) {
        visitPoints(row.kind.value, collect);
    }

    // Emission owns the distinction between sequential and explicit work.
    // Keep the two records separate even if one projection has no cleanup.
    const records = [api.openEmission(body, api.textCleanup(body)), api.openEmission(body, api.textFullCleanup(body))];
    for (const event of named) {
        const count = api.variantContexts(event.outcomes) === "Outcomes" ? 1 : event.outcomes.value.length;
        for (let index = 0; index < count; index++) {
            const row = api.eventAt(event, index);
            for (const signal of signals) {
                const answer = row[signal];
                if (answer === null) {
                    continue;
                }
                const impossible = signal !== "replacement" && api.variantOutcome(answer) === "Impossible";
                for (const record of records) {
                    api.emissionHandle(record, event, index, null, signal, impossible ? "impossible" : "written");
                }
            }
        }
    }
    for (const record of records) {
        api.checkEmission(record);
    }
}

export function missingDeparture(api) {
    const source = "export function run(flag: boolean): void { while (flag) {} }";
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    const selected = api.textSelection(result.assembly, "run");
    const body = structuredClone(api.textBody(selected, "run", null));
    const { proof } = api.readings(result.assembly, selected).find(row => row.stamp === body.owner.serial);
    checkNamedOutcomes(api, body, proof);
    const loop = proof.statements
        .map(id => api.textStatement(body, id))
        .find(row => api.variantStatement(row.kind) === "Loop");
    assert.ok(loop.kind.value.exhausted);
    loop.kind.value.exhausted = null;
    assert.throws(() => checkNamedOutcomes(api, body, proof), /Unhandled left in body/);
}
