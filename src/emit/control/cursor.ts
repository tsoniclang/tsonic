import type { Instance } from "@core/bodies/function";
import type { Operation } from "@core/operations/operation";
import type { IdList } from "@base/identity/list";
import { Cursor, type Routine } from "../../tree/routine.js";
import { Guarded, Repeat } from "../../tree/statement.js";
import type { Parameter } from "../../tree/type.js";
import type { Tree } from "../../tree/tree.js";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import type { LivePlace } from "@core/bodies/release";
import { Call } from "@core/operations/call";
import { Arithmetic, Compare, Convert, Not, Unary } from "@core/operations/compute";
import { BreakExit, Choose, ContinueExit, Leave, Loop, ReturnExit, Scope, Start, Yield } from "@core/operations/control";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Block } from "@core/storage/block";
import type { InstanceKey } from "@core/storage/key";
import { InputSlot, isLocal, isTemporary, type Slot } from "@core/storage/slot";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { Stays } from "@program/targets/stays";
import { kindBoolean } from "@types/domains/domains";
import type { Layout } from "../../layout/layout.js";

// A value-only frame with one resumption point. A yield must finish
// the iteration even when nested in one arm of a conditional. The step
// runs on the next request, never on the way out or on early close.
function straight(code: Verified, block: Block, tail: boolean): boolean {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const id = code.body.rows.operation(block, i);
        if (!code.reached(id)) return false;
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        const last = tail && i + 1 === block.count;
        if (is<Yield>(op)) return last;
        if (is<Scope>(op)) {
            if (!straight(code, op.body, last)) return false;
        } else if (is<Choose>(op)) {
            if (!straight(code, op.yes, last) || !straight(code, op.no, last)) return false;
        } else if (is<Leave>(op)) {
            if (!is<BreakExit | ContinueExit>(op.exit)) return false;
        } else if (!is<Borrow | Copy | Move | Write | Arithmetic | Compare | Convert | Not | Unary>(op)) return false;
        if (code.facts.operations.at(id).fails) return false;
    }
    return true;
}

export function concrete(program: Program, code: Verified): boolean {
    const root = code.body.root;
    if (root.count !== 3 || code.body.captures.count !== 0) return false;
    const first: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(root, 0)).operation;
    const scope: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(root, 1)).operation;
    const last: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(root, 2)).operation;
    if (!is<Start>(first) || !is<Scope>(scope) || !is<Leave>(last) || !is<ReturnExit>(last.exit)) return false;
    if (scope.body.count === 0) return false;
    const n = scope.body.count - 1;
    const loop: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(scope.body, n)).operation;
    if (!is<Loop>(loop) || !straight(code, loop.body, true) || !straight(code, loop.step, false)) return false;
    for (let i: uint32 = 0; i < n; i += 1) {
        const op: borrow<Operation> = code.body.rows.operations.at(code.body.rows.operation(scope.body, i)).operation;
        if (!is<Scope>(op) || !straight(code, op.body, false)) return false;
    }
    for (let i: uint32 = 0; i < code.body.rows.slots.count(); i += 1) {
        const slot: borrow<Slot> = code.body.rows.slots.at(new Id<Slot>(i));
        const kind = program.types.kind(slot.type);
        if (!kind.numeric() && !kind.same(kindBoolean)) return false;
        if (isTemporary(slot)) continue;
        if (!slot.content.owned() || (!is<InputSlot>(slot.role) && !isLocal(slot))) return false;
    }
    for (let i: uint32 = 0; i < code.facts.live.count(); i += 1) {
        const place = code.facts.live.at(new Id<LivePlace>(i)).place;
        const slot = code.body.rows.places.at(place).root;
        if (!is<Id<Slot>>(slot) || isTemporary(code.body.rows.slots.at(slot))) return false;
    }
    return true;
}

// Only the shared frame analysis may decide whether a sequence escapes.
// All holders must have the same concrete Rust type, including loop slots.
export function cursors(program: Program, layout: Layout, body: uint32, code: Verified, manual: Uint32Vector): Uint32Vector {
    let slots = zeros(code.body.rows.slots.count());
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target) || op.result === null) continue;
        const target: borrow<Instance> = program.rows.instances.at(op.target);
        if (!target.form.yields || target.form.waits || !layout.frames.inside(body, id)) continue;
        if (!concrete(program, target.code)) continue;
        const stays = new Stays(code.body);
        const holders = stays.holders(op.result);
        let plain = true;
        for (let i: uint32 = 0; i < holders.count(); i += 1) {
            if (manual.at(holders.at(i).position) !== 0) plain = false;
        }
        if (plain) for (let i: uint32 = 0; i < holders.count(); i += 1) slots.replace(holders.at(i).position, 1);
    }
    return move(slots);
}

export function emitCursor(tree: mut<Tree>, routine: Routine, locals: IdList<Parameter>): boolean {
    const element = routine.result.inner;
    if (element === null) return false;
    for (let i: uint32 = 0; i < routine.body.count; i += 1) {
        const row = tree.statement(routine.body, i);
        const action = is<Guarded>(row) ? row.action : null;
        const loop = action === null ? row : tree.statementAt(action);
        if (!is<Repeat>(loop)) continue;
        const item = tree.types.at(element);
        const fields = tree.parameters.run(locals);
        tree.items.add(new Cursor(routine, fields, item, loop, i));
        return true;
    }
    return false;
}
