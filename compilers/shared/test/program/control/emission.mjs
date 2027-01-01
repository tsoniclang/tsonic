import assert from "node:assert/strict";
import { compileEntries, readBody } from "../bodies.mjs";
import { projectOf, readFileOfCases } from "../../cases/read.mjs";
import { build } from "../../cases/current.mjs";
import { signals } from "../bodies/readings/outcomes.mjs";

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
        if (wanted(events, body, proof)) {
            return { body, events, proof };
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
    api.emissionGroup(emission, event, group, signal, how);
}

export async function sequentialCoverage(api) {
    const isBreak = (body, event) => {
        const node = event.point.node;
        return (
            api.variantOccurrence(node) === "StatementRef" &&
            api.variantStatement(api.textStatement(body, node.value).kind) === "BreakLoop"
        );
    };
    const { body, events } = await subject(api, "unions/switch", "a-loop-in-a-case", (rows, b) =>
        rows.some(e => isBreak(b, e)),
    );
    for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
        const actions = calls(api, events, plan);
        const answer = a => api.eventAt(a.event, a.group.representative)[a.signal];
        const entry = a => plan.entries[answer(a).value.transfer.entry.position];
        const empty = a => {
            const start = entry(a);
            return (
                api.variantStart(start.start) === "NoWork" &&
                api.variantSuccess(start.success) === "Arrive" &&
                start.install === null &&
                start.sample.length === 0 &&
                start.changes.length === 0
            );
        };
        const jump = actions.find(a => a.signal === "left" && isBreak(body, a.event));
        assert.ok(jump && empty(jump));
        const plain = actions.find(
            a =>
                a.signal === "completed" &&
                api.variantOutcome(answer(a)) === "Path" &&
                api.variantArrival(answer(a).value.transfer.arrival) === "Point" &&
                empty(a),
        );
        const local = actions.find(a => a.signal === "completed" && api.variantOutcome(answer(a)) === "ContinueHere");
        assert.ok(plain && local);
        for (const missing of [
            jump,
            actions.find(a => a.signal === "yes"),
            actions.find(a => a.signal === "no"),
            actions.find(a => a.how === "impossible"),
        ]) {
            assert.ok(missing);
            const record = api.openEmission(body, plan);
            for (const a of actions) {
                if (a !== plain && a !== local && a !== missing) {
                    handle(api, record, a);
                }
            }
            assert.throws(() => api.checkEmission(record), new RegExp("Unhandled " + missing.signal + " in body "));
            handle(api, record, missing);
            api.checkEmission(record);
        }
        // One effective flag write changes the obligation on this same completion.
        const changed = structuredClone(plan);
        changed.entries[entry(plain).key.position].changes.push({});
        const record = api.openEmission(body, changed);
        for (const a of actions) {
            if (a !== plain) {
                handle(api, record, a);
            }
        }
        assert.throws(() => api.checkEmission(record), /Unhandled completed/);
        handle(api, record, plain);
        api.checkEmission(record);
    }
}

export async function reachableEmission(api) {
    for (const [file, name, outcome] of [
        ["records/instances/creation", "a-loop-that-never-ends", "Path"],
        ["ownership/control/short-circuit", "skipped-operands-keep-owners", null],
    ]) {
        function excluded(event) {
            if (event.reachable || (outcome === "Path" && api.phaseName(event.phase) !== "Resume")) {
                return false;
            }
            const result = api.eventAt(event, 0).completed;
            return outcome === null ? result === null : result !== null && api.variantOutcome(result) === outcome;
        }
        const { body, events } = await subject(api, file, name, rows => rows.some(excluded));
        const event = events.find(excluded);
        const plan = api.textFullCleanup(body);
        const record = api.openEmission(body, plan);
        const how = "native";
        for (const group of [null, api.nativeGroups(plan, event)[0]]) {
            assert.throws(() => api.emissionGroup(record, event, group, "completed", how), /Unreachable emission/);
        }
        const actions = calls(api, events, plan);
        const last = actions.find(a => a.signal !== "completed" || a.how === "impossible");
        assert.ok(last);
        for (const action of actions) {
            if (action !== last) {
                handle(api, record, action);
            }
        }
        assert.throws(() => api.checkEmission(record), new RegExp("Unhandled " + last.signal + " in body "));
        handle(api, record, last);
        api.checkEmission(record);
    }
}

export async function labelCoverage(api) {
    // A narrowed subject must still be projected when an earlier type case leaves one payload.
    const selected = compileEntries(
        api,
        `
        export function run(x: int32 | string | null): int32 {
            if (x === null) return -1;
            switch (x) {
                case is<string>: return 0;
                case 5: return 50;
                case is<int32>: return x;
            }
        }
    `,
    );
    const narrowed = readBody(api, selected("run"));
    const [choice] = narrowed.named("switch");
    assert.equal(choice.value.arms.length, 3);
    const comparison = narrowed.expression(choice.value.arms[1].keys[0]).row;
    assert.equal(api.variantExpression(comparison.kind), "Compare");
    const choose = (body, proof) =>
        proof.statements.find(id => api.variantStatement(api.textStatement(body, id).kind) === "Choose");
    for (const name of ["numbers", "a-known-operand", "types-and-values"]) {
        const { body, events, proof } = await subject(api, "unions/value-cases", name, (_, b, p) => choose(b, p));
        const id = choose(body, proof);
        const statement = api.textStatement(body, id);
        const { arms, subject: input } = statement.kind.value;
        const plan = api.textFullCleanup(body);
        const labels = new Set();
        const at = point => {
            const node = point.node;
            const row =
                api.variantOccurrence(node) === "StatementRef"
                    ? api.textStatement(body, node.value)
                    : api.textExpression(body, node.value);
            return row.events[point.phase];
        };
        // Force an obligation on the subject even in a plan with no physical
        // switch storage. The label helper must never pay it for the writer.
        const subjectEntry = api.eventAt(at(input.handoff), 0).completed.value.transfer.entry;
        plan.entries[subjectEntry.position].changes.push({});
        const record = api.openEmission(body, plan);
        const explicit = api.openEmission(body, plan);
        for (const [i, arm] of arms.entries()) {
            if (arm.constants === null) {
                assert.equal(arm.labelPoints, null);
                assert.throws(() => api.emissionLabels(record, body, plan, id, i), /Expected a constant switch arm/);
                continue;
            }
            const points = arm.labelPoints.map(at);
            for (const e of points) {
                assert.ok(!labels.has(e));
                labels.add(e);
            }
            for (const key of arm.keys) {
                const comparison = api.textExpression(body, key.expression);
                assert.ok(points.includes(at(key.handoff)));
                for (const use of [key, comparison.kind.value.left, comparison.kind.value.right]) {
                    for (const e of api.textExpression(body, use.expression).events) {
                        assert.ok(points.includes(e));
                    }
                }
            }
            if (name === "numbers" && i === 0) {
                const joint = statement.events.find(e => api.phaseName(e.phase) === "Test");
                assert.ok(joint && points.includes(joint));
            }
            api.emissionLabels(record, body, plan, id, i);
        }
        assert.ok(labels.size > 0);
        assert.ok(!labels.has(at(input.handoff)));
        for (const e of api.textExpression(body, input.expression).events) {
            assert.ok(!labels.has(e));
        }
        const all = calls(api, events, plan);
        for (const action of all) {
            handle(api, explicit, action);
            if (!labels.has(action.event) && action.event !== at(input.handoff)) {
                handle(api, record, action);
            }
        }
        api.checkEmission(explicit);
        assert.throws(() => api.checkEmission(record), /Unhandled completed/);
        for (const action of all.filter(a => a.event === at(input.handoff))) {
            handle(api, record, action);
        }
        api.checkEmission(record);
        assert.throws(() => api.emissionLabels(record, body, plan, id, arms.length), /Invalid switch arm/);
        if (name === "numbers") {
            const bad = structuredClone(body);
            const test = api
                .textExpression(bad, arms[0].keys[0].expression)
                .events.find(e => api.phaseName(e.phase) === "Test");
            const row = api.eventAt(test, 0);
            row.failed = row.yes;
            assert.throws(() => api.emissionLabels(record, bad, plan, id, 0), /Unexpected effect/);
            const changed = structuredClone(plan);
            changed.entries[row.yes.value.transfer.entry.position].changes.push({});
            assert.throws(() => api.emissionLabels(record, body, changed, id, 0), /cleanup in a constant switch key/);
        }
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
    for (const plan of [api.textCleanup(body), api.textFullCleanup(body)]) {
        const all = calls(api, events, plan);
        const kept = api.openEmission(body, plan);
        const omitted = api.openEmission(body, plan);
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
        assert.throws(() => api.emissionHandle(kept, clear, 0, "replacement", "impossible"), /Invalid disposition/);
        assert.throws(() => api.emissionHandle(kept, clear, 0, "failed", "written"), /Absent emission signal/);
        assert.throws(() => api.emissionHandle(kept, clear, 1, "replacement", "written"), /Invalid emission row/);
        const foreign = all.find(action => action.event !== clear).group;
        assert.throws(
            () => api.emissionGroup(kept, clear, foreign, "replacement", "written"),
            /Foreign emission group/,
        );
        api.emissionHandle(omitted, clear, 0, "replacement", "written");
        api.checkEmission(omitted);
    }
    const other = await subject(api, "failure/results/waiting", "replace-during-return", rows =>
        rows.some(e => Array.isArray(e.outcomes.value) && e.outcomes.value.length > 1),
    );
    const plan = api.textFullCleanup(other.body);
    const grouped = calls(api, other.events, plan);
    const shared = grouped.find(
        a => a.group.indices.length > 1 && (a.signal !== "completed" || a.event.resumesWaiting),
    );
    assert.ok(shared);
    const native = api.openEmission(other.body, plan);
    for (const action of grouped) {
        if (action === shared) {
            api.emissionHandle(native, action.event, action.group.representative, action.signal, action.how);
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
    assert.throws(() => handle(api, api.openEmission(body, api.textCleanup(body)), shared), /Foreign emission event/);
    assert.throws(() => api.openEmission(body, plan), /Foreign emission cleanup/);
}

export async function acknowledgement(api) {
    const corpus = new URL("../../cases/corpus/", import.meta.url);
    const expected = new Map([
        ["Enclose", false],
        ["Allocate", false],
        ["Capacity", false],
        ["Access", true],
        ["Inspect", true],
        ["Put", true],
        ["Slide", true],
        ["Transfer", true],
        ["Free", true],
        ["Take", true],
        ["End", true],
    ]);
    const seen = new Set();
    for (const group of ["copy", "cursor", "places", "storage"]) {
        const cases = await readFileOfCases(corpus, "public-contracts/" + group);
        for (const { name, content } of cases) {
            if (!content.accepted) {
                continue;
            }
            const result = api.checkSource(build(api, projectOf(content)));
            assert.ok(result.assembly, name);
            const selection = api.readingSelection(result.assembly, 0);
            const actions = new Set();
            for (const { number, device, proof } of api.readings(result.assembly, selection)) {
                const body = api.readingBody(selection, number, device);
                for (const ref of proof.expressions) {
                    const kind = api.textExpression(body, ref).kind;
                    if (api.variantExpression(kind) !== "Call") {
                        continue;
                    }
                    const invocation = kind.value.target;
                    if (api.variantTarget(invocation.target) !== "MachineTarget") {
                        continue;
                    }
                    const op = invocation.target.value.operation;
                    if (!["Interior", "Storage"].includes(api.variantMachine(op))) {
                        continue;
                    }
                    const action = op.value.action.label;
                    assert.equal(invocation.acknowledged, expected.get(action), name + " " + action);
                    actions.add(action);
                    seen.add(action);
                }
            }
            assert.ok(actions.size > 0, name);
        }
    }
    assert.deepEqual(seen, new Set(expected.keys()));
}
