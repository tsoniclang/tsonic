import assert from "node:assert/strict";
import { projectOf, readFileOfCases } from "../../cases/read.mjs";
import { build } from "../../cases/current.mjs";

const signals = ["completed", "failed", "left", "yes", "no", "exhausted", "closed", "replacement"];

async function subject(api, file, name, wanted) {
    const cases = await readFileOfCases(new URL("../../cases/corpus/", import.meta.url), file);
    const project = projectOf(cases.find(row => row.content.name === name).content);
    const answer = api.checkSource(build(api, project));
    assert.ok(answer.assembly, name);
    const selected = api.textSelection(answer.assembly, "run");
    for (const { number, device, proof } of api.readings(answer.assembly, selected)) {
        const body = api.readingBody(selected, number, device);
        const events = [
            ...proof.statements.flatMap(id => api.textStatement(body, id).events),
            ...proof.expressions.flatMap(id => api.textExpression(body, id).events),
        ];
        if (wanted(events)) {
            return { body, events };
        }
    }
    assert.fail("missing emission fixture " + name);
}

function calls(api, events, plan) {
    const actions = [];
    for (const event of events) {
        if (!event.reachable) {
            continue;
        }
        for (const group of api.nativeGroups(plan, event)) {
            const row = api.eventAt(event, group.representative);
            for (const signal of signals) {
                const replacing = api.emissionReplacing(signal);
                assert.equal(replacing, signal === "replacement");
                const answer = replacing ? row.replacement : api.emissionOutcome(row, signal);
                assert.deepEqual(answer, row[signal]);
                if (answer === null) {
                    continue;
                }
                const impossible = !replacing && api.variantOutcome(answer) === "Impossible";
                actions.push({
                    event,
                    group,
                    signal,
                    how: impossible ? "impossible" : replacing ? "written" : "native",
                });
            }
        }
    }
    return actions;
}

function handle(api, emission, action) {
    const { event, group, signal, how } = action;
    api.emissionHandle(emission, event, group.representative, group, signal, how);
}

export async function reachableEmission(api) {
    for (const [file, name, outcome] of [
        ["records/instances/creation", "a-loop-that-never-ends", "Path"],
        ["ownership/control/short-circuit", "skipped-operands-keep-owners", "Impossible"],
    ]) {
        function excluded(event) {
            if (event.reachable || (outcome === "Path" && api.phaseName(event.phase) !== "Resume")) {
                return false;
            }
            const result = api.eventAt(event, 0).completed;
            return result !== null && api.variantOutcome(result) === outcome;
        }
        const { body, events } = await subject(api, file, name, rows => rows.some(excluded));
        const event = events.find(excluded);
        const plan = api.textFullCleanup(body);
        const record = api.openEmission(body);
        const how = outcome === "Path" ? "native" : "impossible";
        for (const group of [null, api.nativeGroups(plan, event)[0]]) {
            assert.throws(() => api.emissionHandle(record, event, 0, group, "completed", how), /Unreachable emission/);
        }
        const actions = calls(api, events, plan);
        const last = actions.pop();
        assert.ok(last);
        for (const action of actions) {
            handle(api, record, action);
        }
        assert.throws(() => api.checkEmission(record), new RegExp("Unhandled " + last.signal + " in body "));
        handle(api, record, last);
        api.checkEmission(record);
    }
}

export async function emissionCoverage(api) {
    const isClear = event => api.phaseName(event.phase) === "Invoke" && api.eventAt(event, 0).replacement !== null;
    const { body, events } = await subject(
        api,
        "failure/releases/remaining-parts",
        "a-shortening-in-a-generic-constructor",
        rows => rows.some(isClear),
    );
    const clear = events.find(isClear);
    assert.throws(() => api.emissionOutcome(api.eventAt(clear, 0), "replacement"), /Replacement has an entry key/);
    const omitted = api.openEmission(body);
    for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
        const all = calls(api, events, plan);
        const kept = api.openEmission(body);
        for (const action of all) {
            handle(api, kept, action);
            if (action.event !== clear || action.signal !== "replacement") {
                handle(api, omitted, action);
            }
        }
        api.checkEmission(kept);
        const expected = new RegExp(
            "Unhandled replacement in body " +
                body.number +
                " expression " +
                clear.point.node.value.position +
                " phase " +
                clear.point.phase +
                " row 0",
        );
        assert.throws(() => api.checkEmission(omitted), expected);
        assert.throws(
            () => api.emissionHandle(kept, clear, 0, null, "replacement", "impossible"),
            /Invalid disposition/,
        );
        assert.throws(() => api.emissionHandle(kept, clear, 0, null, "failed", "written"), /Absent emission signal/);
        assert.throws(() => api.emissionHandle(kept, clear, 1, null, "replacement", "written"), /Invalid emission row/);
        const foreign = all.find(action => action.event !== clear).group;
        assert.throws(
            () => api.emissionHandle(kept, clear, 0, foreign, "replacement", "written"),
            /Foreign emission group/,
        );
    }
    api.emissionHandle(omitted, clear, 0, null, "replacement", "written");
    api.checkEmission(omitted);
    const other = await subject(api, "failure/results/waiting", "replace-during-return", rows =>
        rows.some(e => Array.isArray(e.outcomes.value) && e.outcomes.value.length > 1),
    );
    const grouped = calls(api, other.events, api.textFullCleanup(other.body));
    const shared = grouped.find(a => a.group.indices.length > 1);
    assert.ok(shared);
    const native = api.openEmission(other.body);
    for (const action of grouped) {
        if (action === shared) {
            api.emissionHandle(native, action.event, action.group.representative, null, action.signal, action.how);
        } else {
            handle(api, native, action);
        }
    }
    assert.throws(
        () => api.checkEmission(native),
        new RegExp("Unhandled " + shared.signal + " .* row " + shared.group.indices[1]),
    );
    handle(api, native, shared);
    api.checkEmission(native);
    assert.throws(() => handle(api, omitted, shared), /Foreign emission event/);
}
