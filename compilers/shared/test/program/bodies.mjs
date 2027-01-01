import assert from "node:assert/strict";
import { compileClient } from "./build.mjs";

// Exercise the closed forms without compiling a source program into the expected rows.
export async function checkBodyForms() {
    const api = await compileClient("test/program/ownership/ticket.tsonic.ts");
    assert.equal(api.traversalForms(), true);
    assert.equal(api.boundaryForms(), true);
    assert.equal(api.cleanupForms(), true);
    assert.equal(api.tableForms(), true);
    assert.equal(api.constructorReceiver(), true);
    assert.equal(api.emptyEntries(), true);
    assert.equal(api.blockOrder(), true);
    assert.equal(api.ticketTrace(), true);
    const rows = await compileClient("test/program/ownership/forms.tsonic.ts");
    assert.equal(rows.bodyReaders(), true);
    assert.equal(rows.exactUses(), true);
    assert.equal(rows.indexedUses(), true);
    assert.equal(rows.returnUses(), true);
    assert.equal(rows.operationForms(), true);
    assert.equal(rows.pathInputs(), true);
    assert.equal(rows.builtInForms(), true);
    const selection = await compileClient("test/program/ownership/selection.tsonic.ts");
    assert.equal(selection.selectionIssues(), true);
    assert.equal(selection.chosenTicket(), true);
    assert.equal(selection.selectedHook(), true);
    assert.equal(selection.implicitEnds(), true);
    assert.equal(selection.patternSite(), true);
    assert.equal(selection.callDependencies(), true);
    assert.equal(selection.selectedLoans(), true);
    assert.equal(selection.externalEffects(), true);
}

export async function bodyClient(extra = []) {
    return compileClient("test/program/client.tsonic.ts", { roots: ["src/index.ts", ...extra] });
}

export function compileEntries(api, text, driver = null) {
    const project = api.createProject(false);
    api.limitSource(project, 20, 1000000, 100000, 100);
    api.limitAnalysis(project, 512, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    if (driver) {
        driver(api, project);
    }
    const result = api.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.line, row.site.column, row.reason]),
        [],
        text,
    );
    assert.ok(result.assembly, JSON.stringify(result.issue ?? result.limit));
    return name => api.sample(result.assembly, name);
}

function record(row, name, position) {
    return { position, row, name, value: row.kind.value, events: row.events };
}

export function readBody(api, sample) {
    const statements = Array.from({ length: sample.statements }, (_, i) => {
        const row = api.statementAt(sample, i);
        return record(row, api.statementKind(row), i);
    });
    const expressions = Array.from({ length: sample.expressions }, (_, i) => {
        const row = api.expressionAt(sample, i);
        return record(row, api.expressionKind(row), i);
    });
    return {
        sample,
        statements,
        expressions,
        named: name => [...statements, ...expressions].filter(row => row.name === name),
        event(point) {
            const nodes = api.isExpression(point) ? expressions : statements;
            const event = nodes[point.node.value.position].events[point.phase];
            assert.deepEqual(event.point, point);
            return event;
        },
        expression(use) {
            const row = expressions[use.expression.position];
            assert.deepEqual(api.observed(sample, use).site, row.row.site);
            return row;
        },
        place(use) {
            return this.expression(use).row.place;
        },
        site(event) {
            const nodes = api.isExpression(event.point) ? expressions : statements;
            return nodes[event.point.node.value.position].row.site;
        },
    };
}
