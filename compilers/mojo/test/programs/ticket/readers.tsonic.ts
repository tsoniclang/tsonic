import { type BindingRef, type StatementRef } from "@core/bodies/structure";
import { type ExpressionKind, Call, Wait } from "@core/bodies/expressions";
import { type StatementKind, Evaluate, Loop, Protected, Sequence } from "@core/bodies/statements";
import type { Assembly } from "@program/rows/program";
import { Host, type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import { Action, EndValue, Ordered } from "@program/targets/control/cleanup";
import {
    ErrorDelivery,
    ValueDelivery,
    Path,
    type ItemDelivery,
    type Use,
    type Suspension,
} from "@program/targets/control/events";
import { SelectionIssue } from "@program/targets/publication/select";
import { createList, rowAt, rowCount } from "@platform/list";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { OutputOrder, selectExports } from "../../../src/selection/exports.js";
import { MojoOptions } from "../../../src/project/options.js";
import { eventAt, outcomesAt } from "../../../src/emit/frame/events.js";

// The ticket fixture has an outer try, a loop and a finalizer. Assert that the
// actual selected child and the received failure belong to the same wait.
function deliveries(body: SelectedBody, child: StatementRef): boolean {
    const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(child).kind;
    if (!is<Evaluate<Use>>(statement)) {
        return false;
    }
    const expression: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(
        statement.value.expression,
    ).kind;
    if (!is<Wait<Use, Suspension>>(expression)) {
        return false;
    }
    const task: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(expression.task.expression).kind;
    if (!is<Call<Use, Invocation>>(task) || task.target.fails) {
        return false;
    }
    const wait: borrow<Suspension> = expression.waiting;
    if (rowCount(wait.cases) === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        const childBinding = active.outstanding;
        if (childBinding === null || childBinding.position !== 4 || rowCount(active.deliveries) !== 2) {
            return false;
        }
        if (!is<ValueDelivery>(rowAt(active.deliveries, 0)) || !is<ErrorDelivery>(rowAt(active.deliveries, 1))) {
            return false;
        }
        const waitEdges = outcomesAt(eventAt(body, wait.point), active.context);
        const resumeEdges = outcomesAt(eventAt(body, wait.resume), active.context);
        if (!is<Path>(waitEdges.closed) || !is<Path>(resumeEdges.failed)) {
            return false;
        }
    }
    return true;
}

function ticket(body: SelectedBody): boolean {
    const outer: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(body.root).kind;
    if (!is<Sequence>(outer)) {
        return false;
    }
    const guard: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(outer.children, 0)).kind;
    if (!is<Protected>(guard) || guard.handler !== null || guard.finalizer === null) {
        return false;
    }
    const region: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(guard.body).kind;
    if (!is<Sequence>(region)) {
        return false;
    }
    const loop: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(region.children, 0)).kind;
    if (!is<Loop<Use>>(loop)) {
        return false;
    }
    const round: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(loop.body).kind;
    if (!is<Sequence>(round) || rowCount(round.children) !== 2) {
        return false;
    }
    const check: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(rowAt(round.children, 0)).kind;
    if (!is<Evaluate<Use>>(check)) {
        return false;
    }
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = body.expression(check.value.expression).kind;
    return is<Call<Use, Invocation>>(call) && call.target.fails && deliveries(body, rowAt(round.children, 1));
}

function stores(body: SelectedBody, expected: uint32): boolean {
    const kept = createList<BindingRef>();
    const cleanup = body.cleanup(kept, null);
    let ends: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region = rowAt(cleanup.regions, i);
        if (region === null || !is<Ordered>(region.form)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.form.ends); j += 1) {
            if (is<EndValue>(rowAt(region.form.ends, j).work)) {
                ends += 1;
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(cleanup.generals); i += 1) {
        const general = rowAt(cleanup.generals, i);
        for (let j: uint32 = 0; j < rowCount(general.steps); j += 1) {
            const step = rowAt(general.steps, j);
            if (is<Action>(step) && is<EndValue>(step.work)) {
                ends += 1;
            }
        }
    }
    return ends === expected;
}

export function effects(assembly: mut<Assembly>, expected: uint32): boolean {
    let options = new MojoOptions();
    options.select(0);
    const selection = selectExports(assembly, options.entries);
    if (is<SelectionIssue>(selection) || rowCount(selection.facts.entries) !== 1) {
        return false;
    }
    const output = new OutputOrder(assembly.program, selection, true);
    if (output.bodies.count() !== expected - 1 || output.externals.count() !== expected + 2) {
        return false;
    }
    const number = selection.facts.bodies.instance(rowAt(selection.facts.entries, 0).instance);
    const body = selection.body(number, new Host());
    return selection.facts.failures.body(number) && stores(body, expected) && ticket(body);
}
