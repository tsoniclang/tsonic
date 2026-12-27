import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { behind } from "../../core/bodies/fillers.js";
import { Inputs, partSlots } from "../../core/bodies/inputs.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { blocksOf } from "../../core/bodies/walk.js";
import { Quoted } from "../../core/operations/build.js";
import { BreakExit, ContinueExit, Leave, Loop, Scope } from "../../core/operations/control.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import { Borrow } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope } from "../../core/storage/marks.js";
import { isTemporary, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../../platform/list.js";
import { validEvidence } from "./evidence.js";
import { validDepartures } from "./departures.js";

// A mark has one definition. A second visit may be a back edge in execution,
// but there must be no such edge in the ownership tree of the written blocks.
function claim(marks: mut<Uint32Vector>, position: uint32): boolean {
    if (position >= marks.count() || marks.at(position) !== 0) return false;
    marks.replace(position, 1);
    return true;
}

class Visit implements ImplicitlyCopyable {
    readonly block: Block;
    readonly next: uint32;
    readonly leave: uint32 | null;

    constructor(block: Block, next: uint32, leave: uint32 | null) {
        this.block = block;
        this.next = next;
        this.leave = leave;
    }
}

// 0 = unseen, 1 = on the active path, 2 = closed. The continuation after
// the loop, unlike its body and step, must see the mark as closed.
function active(loops: Uint32Vector, op: Leave): boolean {
    const exit = op.exit;
    if (is<BreakExit>(exit)) return exit.loop.position < loops.count() && loops.at(exit.loop.position) === 1;
    if (is<ContinueExit>(exit)) return exit.loop.position < loops.count() && loops.at(exit.loop.position) === 1;
    return true;
}

export function validTree(rows: BodyRows, root: Block): boolean {
    let seen = zeros(rows.operations.count());
    let loops = zeros(rows.loops.count());
    let scopes = zeros(rows.scopes.count());
    if (!claim(scopes, rootScope().position)) return false;
    let stack = createList<Visit>();
    appendRow(stack, new Visit(root, 0, null));
    let reached: uint32 = 0;
    while (rowCount(stack) !== 0) {
        const visit = popRow(stack);
        const end = visit.leave;
        if (end !== null) loops.replace(end, 2);
        const block = visit.block;
        if (visit.next === block.count) continue;
        const id = rows.operation(block, visit.next);
        if (!claim(seen, id.position)) return false;
        reached += 1;
        const op = rows.operations.at(id).operation;
        if (is<Scope>(op) && !claim(scopes, op.mark.position)) return false;
        if (is<Leave>(op) && !active(loops, op)) return false;
        let close: uint32 | null = null;
        if (is<Loop>(op)) {
            if (!claim(loops, op.mark.position)) return false;
            close = op.mark.position;
        }
        appendRow(stack, new Visit(block, visit.next + 1, close));
        const children = blocksOf(op);
        for (let i = rowCount(children); i > 0; i -= 1) appendRow(stack, new Visit(rowAt(children, i - 1), 0, null));
    }
    return reached === rows.operations.count();
}

function claimAt(marks: mut<Uint32Vector>, id: SlotId, stamp: uint32): boolean {
    if (id.position >= marks.count() || marks.at(id.position) === stamp) return false;
    marks.replace(id.position, stamp);
    return true;
}

// One stamp per operation covers a value callee, each of its ordered
// arguments and the destinations written together by a destructuring.
export function validOperands(rows: BodyRows): boolean {
    let inputs = new Inputs();
    let marks = zeros(rows.slots.count());
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const op = rows.operations.at(new Id<OperationRow>(i)).operation;
        if (is<Quoted>(op)) return false;
        if (is<Split>(op) && (!isTemporary(rows.slots.at(op.first)) || !isTemporary(rows.slots.at(op.second)))) return false;
        if (is<Borrow>(op)) {
            if (!op.access.same(rows.slots.at(op.result).content)) return false;
            const loan = behind(rows, op.place);
            if (loan !== null && op.access.mutable() && !rows.slots.at(loan).content.mutable()) return false;
        }
        inputs.read(rows, op);
        for (let j: uint32 = 0; j < inputs.count(); j += 1) {
            const input = inputs.at(j);
            if (input.taken && !claimAt(marks, input.slot, i + 1)) return false;
        }
        if (is<Parts>(op)) {
            const parts = partSlots(rows, op);
            for (let j: uint32 = 0; j < parts.count(); j += 1) {
                if (!claimAt(marks, parts.at(j), i + 1)) return false;
            }
        }
    }
    return true;
}

export function validateBody(checked: Verified): boolean {
    const facts: borrow<Facts> = checked.facts;
    const n = checked.body.rows.operations.count();
    if (facts.operations.count() !== n || facts.conversion.count() !== n || facts.prefix.count() !== n) return false;
    if (facts.actionUses.count() !== facts.actions.count()) return false;
    if (!validTree(checked.body.rows, checked.body.root) || !validOperands(checked.body.rows)) return false;
    return validDepartures(checked) && validEvidence(checked);
}
