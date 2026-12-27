import { fits } from "../../base/order/range.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { Inputs, partSlots, resultOf } from "../../core/bodies/inputs.js";
import { ArrayBuild, type Build, type Capture, ClosureBuild, Complete, InterfaceBuild, Join, Widen } from "../../core/operations/build.js";
import { Call, EvaluationTarget, type OpenTarget, ValueTarget } from "../../core/operations/call.js";
import { Arithmetic, below, Bound, Compare, type Compute, Convert, Find, Not, OpenCompute, Unary } from "../../core/operations/compute.js";
import { Advance, Await, Background, Choose, type Control, Protect, ReturnExit, ThrowExit, Yield } from "../../core/operations/control.js";
import type { Operation, OperationRow } from "../../core/operations/operation.js";
import { type NamedElement, type Parts, partsOf, Unpack } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import { Copy, Move, Pin, type Transfer, Unpin, Write } from "../../core/operations/transfer.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Facts, Verified } from "../../core/bodies/verified.js";
import { validDepartures } from "./departures.js";
import { blocksOf } from "../../core/bodies/walk.js";
import { BreakExit, ContinueExit, Leave, Loop, Scope } from "../../core/operations/control.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope } from "../../core/storage/marks.js";
import { ElementStep, type Operand, Place, selector, SharedStep, type Step, type Taken } from "../../core/storage/place.js";
import type { Run } from "../../core/storage/run.js";
import { CaptureSlot, InputSlot, isTemporary, Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../../platform/list.js";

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
    let seen = new Uint32Vector(rows.operations.count());
    let loops = new Uint32Vector(rows.loops.count());
    let scopes = new Uint32Vector(rows.scopes.count());
    seen.extend(rows.operations.count());
    loops.extend(rows.loops.count());
    scopes.extend(rows.scopes.count());
    if (!claim(scopes, rootScope().position)) return false;
    let stack = createList<Visit>();
    appendRow(stack, new Visit(root, 0, null));
    let reached: uint32 = 0;
    while (rowCount(stack) !== 0) {
        const visit = popRow(stack);
        const end = visit.leave;
        if (end !== null) loops.replace(end, 2);
        const block = visit.block;
        if (!fits(block.first, block.count, rows.pool.count())) return false;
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

// Check both directions. Counting roles alone misses two entries naming
// the same input. Looking only at the runs misses omitted input slots.
function validParameters(body: Body, slots: Run<Slot>, captures: boolean): boolean {
    const rows: borrow<BodyRows> = body.rows;
    if (!fits(slots.first, slots.count, rows.pool.count())) return false;
    if (slots.count > rows.slots.count()) return false;
    for (let i: uint32 = 0; i < slots.count; i += 1) {
        const id = rows.pool.at(slots, i);
        if (id.position >= rows.slots.count()) return false;
        const slot = rows.slots.at(id);
        if (!slot.scope.same(rootScope())) return false;
        const role = slot.role;
        if (captures) {
            if (!is<CaptureSlot>(role) || role.position !== i) return false;
        } else if (!is<InputSlot>(role) || role.position !== i) return false;
    }
    return true;
}

function validPlace(rows: BodyRows, place: Place): boolean {
    const root = place.root;
    if (is<Id<Slot>>(root) && root.position >= rows.slots.count()) return false;
    if (!fits(place.steps.first, place.steps.count, rows.pool.count())) return false;
    for (let j: uint32 = 0; j < place.steps.count; j += 1) {
        const step = rows.pool.at(place.steps, j);
        if (step.position >= rows.steps.count()) return false;
    }
    return true;
}

function validStep(rows: BodyRows, step: Step): boolean {
    const id = selector(step);
    if (id !== null && id.position >= rows.slots.count()) return false;
    if (is<ElementStep>(step)) {
        const bound = step.bound;
        if (bound !== null && !strictIndex(rows, step, bound)) return false;
    }
    if (is<SharedStep>(step)) {
        if (!fits(step.fields.first, step.fields.count, rows.pool.count())) return false;
        for (let i: uint32 = 0; i < step.fields.count; i += 1) {
            const field = rows.pool.at(step.fields, i);
            if (field.position >= rows.members.count() || rows.members.at(field).position === null) return false;
        }
    }
    return true;
}

export function validLocals(body: Body): boolean {
    const rows: borrow<BodyRows> = body.rows;
    if (!validParameters(body, body.inputs, false) || !validParameters(body, body.captures, true)) return false;
    let inputs: uint32 = 0;
    let captures: uint32 = 0;
    for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
        const slot = rows.slots.at(new Id<Slot>(i));
        if (slot.scope.position >= rows.scopes.count()) return false;
        const role = slot.role;
        if (is<InputSlot>(role)) inputs += 1;
        if (is<CaptureSlot>(role)) captures += 1;
    }
    if (inputs !== body.inputs.count || captures !== body.captures.count) return false;
    for (let i: uint32 = 0; i < rows.places.count(); i += 1) {
        if (!validPlace(rows, rows.places.at(new Id<Place>(i)))) return false;
    }
    for (let i: uint32 = 0; i < rows.steps.count(); i += 1) {
        if (!validStep(rows, rows.steps.at(new Id<Step>(i)))) return false;
    }
    return true;
}

function strictIndex(rows: BodyRows, step: ElementStep, at: uint32): boolean {
    if (at >= rows.operations.count()) return false;
    const op = rows.operations.at(new Id<OperationRow>(at)).operation;
    if (!is<Bound>(op) || !op.comparison.same(below)) return false;
    const index = step.index;
    const check = op.index;
    if (is<Id<Constant>>(index)) return is<Id<Constant>>(check) && check.same(index);
    if (!is<Id<Place>>(check) || check.position >= rows.places.count()) return false;
    const place = rows.places.at(check);
    const root = place.root;
    return place.steps.count === 0 && is<Id<Slot>>(root) && root.same(index);
}

function temporary(rows: BodyRows, slot: SlotId): boolean {
    return slot.position < rows.slots.count() && isTemporary(rows.slots.at(slot));
}

function taken(rows: BodyRows, value: Taken, constants: uint32): boolean {
    return is<Id<Slot>>(value) ? temporary(rows, value) : value.position < constants;
}

function takenList(rows: BodyRows, run: Run<Taken>): boolean {
    if (!fits(run.first, run.count, rows.pool.count())) return false;
    for (let i: uint32 = 0; i < run.count; i += 1) {
        if (rows.pool.at(run, i).position >= rows.taken.count()) return false;
    }
    return true;
}

function operand(rows: BodyRows, value: Operand, constants: uint32): boolean {
    return is<Id<Place>>(value) ? value.position < rows.places.count() : value.position < constants;
}

function validCompute(rows: BodyRows, op: Compute, constants: uint32): boolean {
    if (is<OpenCompute>(op)) return false;
    if (is<Arithmetic>(op)) return operand(rows, op.left, constants) && operand(rows, op.right, constants);
    if (is<Compare>(op)) return operand(rows, op.left, constants) && operand(rows, op.right, constants);
    if (is<Bound>(op)) return operand(rows, op.index, constants) && operand(rows, op.length, constants);
    if (is<Not>(op)) return operand(rows, op.operand, constants);
    if (is<Convert>(op)) return operand(rows, op.operand, constants);
    if (is<Unary>(op)) return operand(rows, op.operand, constants);
    if (is<Find>(op)) return !(op.fails && op.misses) && op.map.position < rows.places.count() && operand(rows, op.key, constants);
    return op.place.position < rows.places.count() && fits(op.arms.first, op.arms.count, rows.pool.count());
}

function validTransfer(rows: BodyRows, op: Transfer, constants: uint32): boolean {
    if (is<Unpin>(op)) return temporary(rows, op.pin);
    if (is<Write>(op)) return op.place.position < rows.places.count() && taken(rows, op.value, constants);
    if (is<Pin>(op)) return op.place.position < rows.places.count() && temporary(rows, op.result);
    if (is<Copy>(op)) return op.place.position < rows.places.count();
    if (is<Move>(op)) return op.place.position < rows.places.count();
    return op.place.position < rows.places.count();
}

function validBuild(rows: BodyRows, op: Build, constants: uint32): boolean {
    if (is<Complete>(op)) return op.object.position < rows.slots.count();
    if (is<ArrayBuild>(op)) return takenList(rows, op.elements);
    if (is<Join>(op)) return takenList(rows, op.parts);
    if (is<InterfaceBuild>(op)) return op.value.position < rows.slots.count();
    if (is<Widen>(op)) return taken(rows, op.value, constants);
    if (is<ClosureBuild>(op)) {
        if (!fits(op.captures.first, op.captures.count, rows.pool.count())) return false;
        for (let i: uint32 = 0; i < op.captures.count; i += 1) {
            if (rows.pool.at(op.captures, i).position >= rows.captures.count()) return false;
        }
    }
    return true;
}

function validParts(rows: BodyRows, op: Parts, constants: uint32): boolean {
    if (partsOf(op).position >= rows.slots.count()) return false;
    if (is<Split>(op)) return temporary(rows, op.first) && temporary(rows, op.second) && operand(rows, op.at, constants);
    if (is<Unpack>(op)) return fits(op.parts.first, op.parts.count, rows.pool.count());
    if (!fits(op.named.first, op.named.count, rows.pool.count())) return false;
    let previous: uint32 = 0;
    for (let i: uint32 = 0; i < op.named.count; i += 1) {
        const id = rows.pool.at(op.named, i);
        if (id.position >= rows.elements.count()) return false;
        const position = rows.elements.at(id).position;
        if (position >= op.width || (i !== 0 && position <= previous)) return false;
        previous = position;
    }
    return true;
}

function validControl(rows: BodyRows, op: Control, constants: uint32): boolean {
    if (is<Await>(op)) return taken(rows, op.task, constants);
    if (is<Yield>(op)) return taken(rows, op.value, constants);
    if (is<Background>(op)) return op.value.position < rows.slots.count();
    if (is<Advance>(op)) return op.source.position < rows.slots.count();
    if (is<Choose>(op)) return operand(rows, op.test, constants);
    if (is<Protect>(op)) {
        const handler = op.handler;
        const finalizer = op.finalizer;
        if (handler === null && finalizer === null) return false;
        if (handler !== null && handler.error.position >= rows.slots.count()) return false;
        if (finalizer !== null && finalizer.pending.position >= rows.slots.count()) return false;
    }
    if (is<Leave>(op)) {
        const exit = op.exit;
        if (is<ThrowExit>(exit)) return taken(rows, exit.error, constants);
        if (is<ReturnExit>(exit)) {
            const value = exit.value;
            if (value !== null && value.position >= rows.slots.count()) return false;
        }
    }
    return true;
}

function validOperation(rows: BodyRows, op: Operation, constants: uint32): boolean {
    const result = resultOf(op);
    if (result !== null && result.position >= rows.slots.count()) return false;
    if (is<Compute>(op)) return validCompute(rows, op, constants);
    if (is<Transfer>(op)) return validTransfer(rows, op, constants);
    if (is<Build>(op)) return validBuild(rows, op, constants);
    if (is<Parts>(op)) return validParts(rows, op, constants);
    if (is<Call>(op)) {
        const target = op.target;
        if (is<OpenTarget>(target)) return false;
        if (is<ValueTarget>(target)) {
            if (is<EvaluationTarget>(target.known) || !taken(rows, target.callee, constants)) return false;
        }
        return takenList(rows, op.inputs);
    }
    return validControl(rows, op, constants);
}

function claimAt(marks: mut<Uint32Vector>, id: SlotId, stamp: uint32): boolean {
    if (id.position >= marks.count() || marks.at(id.position) === stamp) return false;
    marks.replace(id.position, stamp);
    return true;
}

// Domain checks precede the common input walk. A stamp covers one operation,
// including a value callee before its arguments and all simultaneous outputs.
export function validOperands(rows: BodyRows, constants: uint32): boolean {
    for (let i: uint32 = 0; i < rows.taken.count(); i += 1) {
        if (!taken(rows, rows.taken.at(new Id<Taken>(i)), constants)) return false;
    }
    for (let i: uint32 = 0; i < rows.captures.count(); i += 1) {
        const capture = rows.captures.at(new Id<Capture>(i));
        if (capture.source.position >= rows.places.count() || capture.value.position >= rows.slots.count()) return false;
    }
    for (let i: uint32 = 0; i < rows.elements.count(); i += 1) {
        if (rows.elements.at(new Id<NamedElement>(i)).slot.position >= rows.slots.count()) return false;
    }
    let inputs = new Inputs();
    let marks = zeros(rows.slots.count());
    for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
        const op = rows.operations.at(new Id<OperationRow>(i)).operation;
        if (!validOperation(rows, op, constants)) return false;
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
    const body: borrow<Body> = checked.body;
    const facts: borrow<Facts> = checked.facts;
    const n = body.rows.operations.count();
    if (facts.operations.count() !== n || facts.conversion.count() !== n || facts.prefix.count() !== n) return false;
    if (facts.actionUses.count() !== facts.actions.count()) return false;
    if (!validTree(body.rows, body.root) || !validLocals(body)) return false;
    return validDepartures(checked);
}
