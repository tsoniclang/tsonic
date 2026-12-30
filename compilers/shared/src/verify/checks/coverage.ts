import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { behind } from "../../core/bodies/fillers.js";
import { type InputSink, type SlotInput, partSlots, resultOf, visitInputs } from "../../core/bodies/inputs.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { blocksOf } from "../../core/bodies/walk.js";
import { Quoted } from "../../core/operations/build.js";
import { Advance, BreakExit, ContinueExit, Leave, Loop, Scope } from "../../core/operations/control.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { ModuleConstantId } from "../../core/storage/key.js";
import type { PlaceId } from "../../core/storage/place.js";
import { rootScope } from "../../core/storage/marks.js";
import { isTemporary, loopSlot, Slot, type SlotId, SlotUse } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { checkedConditions, type ConditionFacts } from "../places/conditions.js";
import type { ReplayDuties } from "./occupancy.js";
import { hasExclusions, validExclusions, validEvidence } from "./evidence.js";
import { validDepartures } from "./departures.js";
import { validPoints } from "./points.js";

// A mark has one definition. A second visit may be a back edge in execution,
// but there must be no such edge in the ownership tree of the written blocks.
function claim(marks: mut<Uint32Vector>, position: uint32): boolean {
    if (position >= marks.count() || marks.at(position) !== 0) {
        return false;
    }
    marks.replace(position, 1);
    return true;
}

class Visit implements ImplicitlyCopyable {
    readonly block: Block;
    readonly next: uint32;
    readonly leave: uint32 | null;
    readonly scope: uint32 | null;

    constructor(block: Block, next: uint32, leave: uint32 | null, scope: uint32 | null) {
        this.scope = scope;
        this.block = block;
        this.next = next;
        this.leave = leave;
    }
}

// 0 = unseen, 1 = on the active path, 2 = closed. The continuation after
// the loop, unlike its body and step, must see the mark as closed.
function active(loops: Uint32Vector, op: Leave): boolean {
    const exit = op.exit;
    if (is<BreakExit>(exit)) {
        return exit.loop.position < loops.count() && loops.at(exit.loop.position) === 1;
    }
    if (is<ContinueExit>(exit)) {
        return exit.loop.position < loops.count() && loops.at(exit.loop.position) === 1;
    }
    return true;
}

export interface ClosedOperations {
    values(): uint32;
    matches(id: OperationId): boolean;
}

export function validTree(rows: BodyRows, root: Block): boolean {
    return walk(rows, root, null);
}

function walk(rows: BodyRows, root: Block, closed: ClosedOperations | null): boolean {
    let operands = new Operands(rows.slots.count(), closed === null ? null : closed.values());
    let seen = zeros(rows.operations.count());
    let loops = zeros(rows.loops.count());
    let scopes = zeros(rows.scopes.count());
    if (!claim(scopes, rootScope().position)) {
        return false;
    }
    let stack = createList<Visit>();
    appendRow(stack, new Visit(root, 0, null, null));
    let reached: uint32 = 0;
    while (rowCount(stack) !== 0) {
        const visit = popRow(stack);
        const end = visit.leave;
        if (end !== null) {
            loops.replace(end, 2);
        }
        const left = visit.scope;
        if (left !== null) {
            scopes.replace(left, 2);
        }
        const block = visit.block;
        if (visit.next === block.count) {
            continue;
        }
        const id = rows.operation(block, visit.next);
        if (!claim(seen, id.position)) {
            return false;
        }
        reached += 1;
        const op = rows.operations.at(id).operation;
        if (!operands.valid(rows, id.position, scopes)) {
            return false;
        }
        if (closed !== null && !closed.matches(id)) {
            return false;
        }
        const scope = is<Scope>(op) ? op.mark.position : null;
        if (scope !== null && !claim(scopes, scope)) {
            return false;
        }
        if (is<Leave>(op) && !active(loops, op)) {
            return false;
        }
        let close: uint32 | null = null;
        if (is<Loop>(op)) {
            if (!claim(loops, op.mark.position)) {
                return false;
            }
            close = op.mark.position;
        }
        appendRow(stack, new Visit(block, visit.next + 1, close, scope));
        const children = blocksOf(op);
        for (let i = rowCount(children); i > 0; i -= 1) {
            appendRow(stack, new Visit(rowAt(children, i - 1), 0, null, null));
        }
    }
    return reached === rows.operations.count();
}

function claimAt(marks: mut<Uint32Vector>, id: SlotId, stamp: uint32): boolean {
    if (id.position >= marks.count() || marks.at(id.position) === stamp) {
        return false;
    }
    marks.replace(id.position, stamp);
    return true;
}

// One stamp per operation covers a value callee, each of its ordered
// arguments and the destinations written together by a destructuring.
class Operands implements InputSink {
    private inputs: List<SlotInput>;
    private marks: Uint32Vector;
    private readonly values: uint32 | null;
    private outside: boolean;

    constructor(slots: uint32, values: uint32 | null) {
        this.inputs = createList<SlotInput>();
        this.marks = zeros(slots);
        this.values = values;
        this.outside = false;
    }

    input(this: mut<Operands>, value: SlotInput): void {
        appendRow(this.inputs, value);
    }
    constant(this: mut<Operands>, id: ConstantId, _take: boolean): void {
        const end = this.values;
        if (end !== null && id.position >= end) {
            this.outside = true;
        }
    }
    path(this: mut<Operands>, _id: PlaceId): void {}
    global(this: mut<Operands>, _id: ModuleConstantId): void {}

    valid(this: mut<Operands>, rows: BodyRows, i: uint32, scopes: Uint32Vector | null): boolean {
        const op = rows.operations.at(new Id<OperationRow>(i)).operation;
        const result = resultOf(op);
        if (result !== null && !inScope(rows, scopes, result)) {
            return false;
        }
        if (is<Write>(op)) {
            const root = rows.places.at(op.place).root;
            if (is<Id<Slot>>(root) && !inScope(rows, scopes, root)) {
                return false;
            }
        }
        if (is<Quoted>(op)) {
            return false;
        }
        if (is<Split>(op) && (!isTemporary(rows.slots.at(op.first)) || !isTemporary(rows.slots.at(op.second)))) {
            return false;
        }
        if (is<Borrow>(op)) {
            if (!op.access.same(rows.slots.at(op.result).content)) {
                return false;
            }
            const loan = behind(rows, op.place);
            if (loan !== null && op.access.mutable() && !rows.slots.at(loan).content.mutable()) {
                return false;
            }
        }
        while (rowCount(this.inputs) !== 0) {
            popRow(this.inputs);
        }
        visitInputs(this, rows, op);
        if (this.outside) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(this.inputs); j += 1) {
            const input = rowAt(this.inputs, j);
            if (!inScope(rows, scopes, input.slot)) {
                return false;
            }
            if (!input.taken) {
                continue;
            }
            const slot = rows.slots.at(input.slot);
            const role = slot.role;
            if (is<Advance>(op) ? !is<SlotUse>(role) || !role.same(loopSlot) : !isTemporary(slot)) {
                return false;
            }
            if (!claimAt(this.marks, input.slot, i + 1)) {
                return false;
            }
        }
        if (is<Parts>(op)) {
            const parts = partSlots(rows, op);
            for (let j: uint32 = 0; j < parts.count(); j += 1) {
                if (!inScope(rows, scopes, parts.at(j)) || !claimAt(this.marks, parts.at(j), i + 1)) {
                    return false;
                }
            }
        }
        return true;
    }
}

function inScope(rows: BodyRows, scopes: Uint32Vector | null, id: SlotId): boolean {
    return scopes === null || scopes.at(rows.slots.at(id).scope.position) === 1;
}

export function validOperands(rows: BodyRows): boolean {
    let operands = new Operands(rows.slots.count(), null);
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        if (!operands.valid(rows, i, null)) {
            return false;
        }
    }
    return true;
}

export function validateBody(checked: Verified, closed: ClosedOperations | null): boolean {
    const facts: borrow<Facts> = checked.facts;
    const n = checked.body.rows.operations.count();
    if (facts.operations.count() !== n || facts.conversion.count() !== n || facts.prefix.count() !== n) {
        return false;
    }
    if (facts.actionUses.count() !== facts.actions.count()) {
        return false;
    }
    if ((closed !== null && checked.body.rows.hasSupplies()) || !walk(checked.body.rows, checked.body.root, closed)) {
        return false;
    }
    return validDepartures(checked) && validEvidence(checked) && (closed === null || validPoints(checked));
}

// Only closed rows supply constants and union layouts. One walk supplies
// both the reachability of each claimed exclusion and the owner's live arm.
export function validateDuties(code: Verified, duties: ReplayDuties, closed: ConditionFacts, narrow: boolean): boolean {
    const exclusions = hasExclusions(code);
    if (!narrow && !exclusions) {
        return duties.replay(null, null);
    }
    const conditions = checkedConditions(code, closed);
    if (exclusions && !validExclusions(code, conditions)) {
        return false;
    }
    return duties.replay(narrow ? closed : null, narrow ? conditions : null);
}
