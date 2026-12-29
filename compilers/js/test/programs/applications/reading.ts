import { Call, type ExpressionKind, Wait } from "@core/bodies/expressions";
import { Evaluate, Loop, Protected, Sequence, type StatementKind } from "@core/bodies/statements";
import { Handoff, Invoke, Observe, type StatementRef, Suspend, Test } from "@core/bodies/structure";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Assembly } from "@program/rows/program";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import {
    ErrorDelivery,
    type Event,
    FinalizeAt,
    type ItemDelivery,
    type Outcome,
    Outcomes,
    Path,
    type Suspension,
    type Use,
    ValueDelivery,
} from "@program/targets/control/events";
import { SelectionIssue } from "@program/targets/control/select";
import { projectCleanup } from "../../../src/emit/cleanup/entries.js";
import { eventAt, samePoint } from "../../../src/emit/frame/events.js";
import { OutputModules } from "../../../src/selection/modules.js";
import { JavaScriptChoices, prepare } from "../../../src/selection/request.js";

function emptyCall(body: SelectedBody, input: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(input.expression).kind;
    return (
        is<Call<Use, Invocation>>(kind) &&
        kind.callee === null &&
        kind.receiver === null &&
        rowCount(kind.inputs) === 0 &&
        is<Handoff>(eventAt(body, kind.handoff).phase) &&
        is<Invoke>(eventAt(body, kind.invoke).phase) &&
        is<Observe>(eventAt(body, input.observe).phase)
    );
}

function variant(event: Event, context: uint32): borrow<Outcomes, event> {
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(rows)) {
        return rows;
    }
    return rowAt(rows, context);
}

function delivery(body: SelectedBody, waiting: Suspension, finalizer: StatementRef): boolean {
    const event = eventAt(body, waiting.point);
    if (!is<Suspend>(event.phase) || rowCount(waiting.cases) !== 1) {
        return false;
    }
    const active = rowAt(waiting.cases, 0);
    let value = false;
    let error = false;
    for (let i: uint32 = 0; i < rowCount(active.deliveries); i += 1) {
        const signal = rowAt(active.deliveries, i);
        if (is<ValueDelivery>(signal)) {
            value = true;
        }
        if (is<ErrorDelivery>(signal)) {
            error = true;
        }
    }
    const outcomes = variant(event, active.context);
    const failure: borrow<Outcome | null> = outcomes.failed;
    if (
        !value ||
        !error ||
        outcomes.completed === null ||
        (waiting.cancellable && outcomes.closed === null) ||
        !is<Path>(failure)
    ) {
        return false;
    }
    const target = failure.transfer.arrival;
    const cleanup = projectCleanup(body);
    const entry = failure.transfer.entry;
    return (
        is<FinalizeAt>(target) &&
        target.body.position === finalizer.position &&
        entry.owner.serial === cleanup.owner.serial &&
        rowAt(cleanup.entries, entry.position).key.position === entry.position
    );
}

function iteration(body: SelectedBody, loop: Loop<Use>, finalizer: StatementRef): boolean {
    const predicate: borrow<Use | null> = loop.test;
    if (predicate === null || !emptyCall(body, predicate)) {
        return false;
    }
    const decision = predicate.decision;
    if (decision === null || !is<Test>(eventAt(body, decision).phase) || !samePoint(predicate.handoff, decision)) {
        return false;
    }
    const block: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(loop.body).kind;
    if (!is<Sequence>(block) || rowCount(block.children) !== 2) {
        return false;
    }
    const check: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(block.children, 0)).kind;
    const pause: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(block.children, 1)).kind;
    if (!is<Evaluate<Use>>(check) || !emptyCall(body, check.value) || !is<Evaluate<Use>>(pause)) {
        return false;
    }
    const wait: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(pause.value.expression).kind;
    return (
        is<Wait<Use, Suspension>>(wait) &&
        emptyCall(body, wait.task) &&
        is<Observe>(eventAt(body, pause.value.observe).phase) &&
        delivery(body, wait.waiting, finalizer)
    );
}

function ticket(body: SelectedBody): boolean {
    const root: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(body.root).kind;
    if (!body.canSuspend || !is<Sequence>(root) || rowCount(root.children) !== 1) {
        return false;
    }
    const region: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(root.children, 0)).kind;
    if (!is<Protected>(region) || region.finalizer === null) {
        return false;
    }
    const main: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(region.body).kind;
    const last: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(region.finalizer).kind;
    if (!is<Sequence>(main) || !is<Sequence>(last) || rowCount(main.children) !== 1 || rowCount(last.children) !== 1) {
        return false;
    }
    const loop: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(main.children, 0)).kind;
    const finish: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(last.children, 0)).kind;
    return (
        is<Loop<Use>>(loop) &&
        is<Evaluate<Use>>(finish) &&
        emptyCall(body, finish.value) &&
        iteration(body, loop, region.finalizer)
    );
}

export function ticketBindings(assembly: mut<Assembly>): boolean {
    let choices = new JavaScriptChoices();
    choices.name(0, "run");
    const request = prepare(assembly, choices);
    if (is<SelectionIssue>(request)) {
        return false;
    }
    if (rowCount(request.selection.facts.entries) !== 1 || request.externals.count() !== request.program.externals()) {
        return false;
    }
    const modules = new OutputModules(request.program, request.selection);
    if (modules.count() !== 1 || modules.at(0).functions.count() !== request.program.instances()) {
        return false;
    }
    return ticket(request.selection.body(request.bodies.at(0), new Host()));
}
