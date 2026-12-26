import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Test } from "@core/operations/compute";
import type { Operation, OperationRow } from "@core/operations/operation";
import { Borrow, Write } from "@core/operations/transfer";
import { type Place, ArmStep, TargetStep } from "@core/storage/place";
import { InputSlot, SlotUse, constantSlot, type Slot, isTemporary } from "@core/storage/slot";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { builtFind, builtSlice } from "@types/builtins/operations";

function argument(code: Verified, op: Call, index: uint32): Id<Slot> | null {
    const value = code.body.rows.taken.at(code.body.rows.pool.at(op.inputs, index));
    return is<Id<Slot>>(value) ? value : null;
}

// Both the search and slice must use the exact same immutable loan.
function source(code: Verified, defs: Uint32Vector, call: Call): Id<Slot> | null {
    const slot = argument(code, call, 0);
    if (slot === null || defs.at(slot.position) === 0) return null;
    const loan: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(slot.position) - 1)).operation;
    if (!is<Borrow>(loan) || !loan.access.read()) return null;
    const text: borrow<Place> = code.body.rows.places.at(loan.place);
    const root = text.root;
    if (!is<Id<Slot>>(root) || text.steps.count !== 1) return null;
    if (!is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(text.steps, 0)))) return null;
    const input: borrow<Slot> = code.body.rows.slots.at(root);
    const role = input.role;
    if (!input.content.read()) return null;
    if (is<InputSlot>(role) || (is<SlotUse>(role) && role.same(constantSlot))) return root;
    return null;
}

class Offset {
    readonly found: Id<Slot>;
    readonly local: Id<Slot>;
    readonly input: Id<Slot>;

    constructor(found: Id<Slot>, local: Id<Slot>, input: Id<Slot>) {
        this.found = found;
        this.local = local;
        this.input = input;
    }

    mark(views: mut<Uint32Vector>): void {
        views.replace(this.found.position, 2);
        views.replace(this.local.position, 2);
        views.replace(this.input.position, 2);
    }
}

function search(code: Verified, defs: Uint32Vector, uses: Uint32Vector, text: Id<Slot>, input: Id<Slot>): Offset | null {
    if (uses.at(input.position) !== 1 || defs.at(input.position) === 0) return null;
    const loan: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(input.position) - 1)).operation;
    if (!is<Borrow>(loan) || !loan.access.read()) return null;
    const arm: borrow<Place> = code.body.rows.places.at(loan.place);
    const root = arm.root;
    if (!is<Id<Slot>>(root) || arm.steps.count !== 1 || uses.at(root.position) !== 1) return null;
    if (!is<ArmStep>(code.body.rows.steps.at(code.body.rows.pool.at(arm.steps, 0)))) return null;
    const role = code.body.rows.slots.at(root).role;
    if (!is<SlotUse>(role) || !role.same(constantSlot)) return null;
    const at = defs.at(root.position);
    if (at === 0 || at === 0xffff_ffff) return null;
    const write: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(at - 1)).operation;
    if (!is<Write>(write)) return null;
    const found = write.value;
    if (!is<Id<Slot>>(found) || uses.at(found.position) !== 1 || defs.at(found.position) === 0) return null;
    if (!isTemporary(code.body.rows.slots.at(found))) return null;
    const find: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(defs.at(found.position) - 1)).operation;
    if (!is<Call>(find) || find.inputs.count !== 2) return null;
    const target = find.target;
    if (!is<BuiltInTarget>(target) || !target.operation.same(builtFind)) return null;
    const origin = source(code, defs, find);
    return origin !== null && origin.same(text) ? new Offset(found, root, input) : null;
}

export function offsets(code: Verified, defs: Uint32Vector, counts: Uint32Vector, views: mut<Uint32Vector>): void {
    let uses = zeros(counts.count());
    for (let i: uint32 = 0; i < counts.count(); i += 1) uses.replace(i, counts.at(i));
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const test: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<Test>(test) || test.shape !== null) continue;
        const path: borrow<Place> = code.body.rows.places.at(test.place);
        const root = path.root;
        if (!is<Id<Slot>>(root) || path.steps.count !== 0) continue;
        const n = uses.at(root.position);
        if (n > 0) uses.replace(root.position, n - 1);
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const call: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<Call>(call) || call.inputs.count !== 3) continue;
        const target = call.target;
        if (!is<BuiltInTarget>(target) || !target.operation.same(builtSlice)) continue;
        const text = source(code, defs, call);
        const from = argument(code, call, 1);
        const to = argument(code, call, 2);
        if (text === null || from === null || to === null) continue;
        const a = search(code, defs, uses, text, from);
        const b = search(code, defs, uses, text, to);
        if (a === null || b === null) continue;
        a.mark(views);
        b.mark(views);
    }
}
