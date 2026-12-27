import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { blocksOf } from "../../core/bodies/walk.js";
import { BreakExit, ContinueExit, Leave, Loop, Scope } from "../../core/operations/control.js";
import type { Block } from "../../core/storage/block.js";
import { rootScope } from "../../core/storage/marks.js";
import { ElementStep, Place, selector, SharedStep, type Step } from "../../core/storage/place.js";
import type { Run } from "../../core/storage/run.js";
import { CaptureSlot, InputSlot, Slot } from "../../core/storage/slot.js";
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
        if (bound !== null && bound >= rows.operations.count()) return false;
    }
    if (is<SharedStep>(step)) {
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
