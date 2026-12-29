import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import { Edge, type EdgeWay, wayCompleted, wayLeft } from "@core/bodies/edge";
import { wholeSlot } from "@core/bodies/fillers";
import {
    Caller,
    Completed,
    FirstStore,
    Install,
    Next,
    Possible,
    Replace,
    type Destination,
} from "@core/bodies/release";
import { Value } from "@core/bodies/ways";
import { Choose, Leave, ReturnExit } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import { isResult, isTemporary, type Slot, type SlotId } from "@core/storage/slot";
import { Site } from "@program/reads/nesting";
import type { Routine } from "../../tree/routine.js";
import { Return } from "../../tree/statement.js";
import type { Plan } from "../slots/plan.js";
import { location } from "../slots/placement.js";

export class ScalarExit implements ImplicitlyCopyable {
    readonly prepared: SlotId;
    readonly result: SlotId;
    readonly leave: OperationId;
    constructor(prepared: SlotId, result: SlotId, leave: OperationId) {
        this.prepared = prepared;
        this.result = result;
        this.leave = leave;
    }
}

function transfer(plan: Plan, id: OperationId, way: EdgeWay): Destination | null {
    const rows = plan.code.starts(id);
    let result: Destination | null = null;
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const start = plan.code.at(rows, i);
        const entry = plan.code.start(start);
        const site = entry.site;
        if (!is<Edge>(site) || !site.way.same(way)) {
            continue;
        }
        const answer = plan.code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        if (result !== null || entry.waiting !== null || entry.closing !== null) {
            return null;
        }
        const route = plan.code.route(answer.route);
        if (route.first !== null || plan.projection.changes(start).count() !== 0) {
            return null;
        }
        result = route.to;
    }
    return result;
}

function preparedArm(plan: Plan, branch: OperationId, block: Block, slot: SlotId): boolean {
    if (block.count === 0) {
        return false;
    }
    const id = plan.code.body.operation(block, block.count - 1);
    const op = plan.code.body.row(id).operation;
    if (!is<Write>(op) || !plan.code.reached(id)) {
        return false;
    }
    const target = wholeSlot(plan.code.body, op.place);
    if (target === null || !target.same(slot)) {
        return false;
    }
    const end = transfer(plan, id, wayCompleted);
    return is<Completed>(end) && end.operation.same(branch);
}

// The return slot has no old value. Only its single scalar store may
// disappear, never a release, a change of presence or a protected exit.
function plainStore(plan: Plan, id: OperationId): boolean {
    const starts = plan.code.starts(id);
    let found = false;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const at = plan.code.at(starts, i);
        const start = plan.code.start(at);
        const answer = plan.code.answer(at);
        if (!is<Possible>(answer) || is<Edge>(start.site)) {
            continue;
        }
        if (found || !is<Replace>(start.site) || !is<FirstStore>(plan.code.replaced(at))) {
            return false;
        }
        if (start.waiting !== null || start.closing !== null || plan.projection.changes(at).count() !== 0) {
            return false;
        }
        const route = plan.code.route(answer.route);
        const first = route.first;
        if (first === null || !is<Completed>(route.to) || !route.to.operation.same(id)) {
            return false;
        }
        const action = plan.code.action(first);
        const work = action.work;
        if (
            !is<Install>(work) ||
            !work.write.same(id) ||
            action.then !== null ||
            plan.projection.changes(first).count() !== 0
        ) {
            return false;
        }
        found = true;
    }
    return found;
}

function follows(plan: Plan, previous: OperationId, next: OperationId): boolean {
    const grant = plan.nesting.at(new Site(next, 0));
    if (grant === null || !grant.here || !grant.producer.same(previous)) {
        return false;
    }
    const destination = transfer(plan, previous, wayCompleted);
    return is<Next>(destination) && destination.operation.same(next);
}

export function scalarExit(plan: Plan, block: Block, index: uint32, end: uint32, row: Routine): ScalarExit | null {
    if (end - index !== 3 || !row.result.scalar || row.result.address || row.outcome !== null || row.iterator) {
        return null;
    }
    if (row.catches !== 0 || row.selectors.len() !== 0 || row.returns.len() !== 0) {
        return null;
    }
    const id = plan.code.body.operation(block, index);
    const choice = plan.code.body.row(id).operation;
    if (!is<Choose>(choice) || plan.code.fails(id)) {
        return null;
    }
    const store = plan.code.body.operation(block, index + 1);
    const last = plan.code.body.operation(block, index + 2);
    const write = plan.code.body.row(store).operation;
    const leave = plan.code.body.row(last).operation;
    if (!is<Write>(write) || !is<Leave>(leave) || !is<ReturnExit>(leave.exit)) {
        return null;
    }
    if (!follows(plan, id, store) || !follows(plan, store, last) || !plainStore(plan, store)) {
        return null;
    }
    const prepared = write.value;
    const result = leave.exit.value;
    if (!is<Id<Slot>>(prepared) || result === null || write.view !== null) {
        return null;
    }
    const destination = wholeSlot(plan.code.body, write.place);
    if (destination === null || !result.same(destination)) {
        return null;
    }
    const source = plan.code.body.slot(prepared);
    const target = plan.code.body.slot(result);
    if (!isTemporary(source) || !isResult(target) || !source.type.same(target.type)) {
        return null;
    }
    if (!source.content.owned() || !target.content.owned() || !row.slots[prepared.position].type.scalar) {
        return null;
    }
    if (!preparedArm(plan, id, choice.yes, prepared) || !preparedArm(plan, id, choice.no, prepared)) {
        return null;
    }
    const to = transfer(plan, last, wayLeft);
    if (!is<Caller>(to) || !is<Value>(to.result) || !to.result.slot.same(result)) {
        return null;
    }
    return new ScalarExit(prepared, result, last);
}

export function finishArm(plan: Plan, exit: ScalarExit | null, row: mut<Routine>): void {
    if (exit === null) {
        return;
    }
    row.scalarChoice = true;
    row.omitted.insert(exit.result.position);
    row.add(location(plan, exit.leave));
    row.add(new Return(exit.prepared.position));
}
