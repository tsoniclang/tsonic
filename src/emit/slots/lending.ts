import type { ClassLayout } from "@core/storage/layout";
import { fieldAt } from "../../layout/class.js";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { Widen } from "@core/operations/build";
import { placeValue } from "../values/place.js";
import { Copy } from "@core/operations/transfer";
import { type PlaceId, ArmStep, FieldStep, TargetStep } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import type { Operation } from "@core/operations/operation";
import { Inputs } from "@core/bodies/inputs";
import { wholeSlot } from "@core/bodies/fillers";
import { Compare, Test } from "@core/operations/compute";
import { Write } from "@core/operations/transfer";
import { InputSlot, SlotUse, constantSlot, isTemporary } from "@core/storage/slot";
import type { TypeId } from "@types/rows/type-rows";
import { Variable, type Routine } from "../../tree/routine.js";
import type { Plan } from "./plan.js";
import { Assign } from "../../tree/statement.js";
import { Reference } from "../../tree/expression.js";
import type { Program } from "@program/rows/program";
import { kindString, kindNominal, kindRecord, kindUnion } from "@types/domains/domains";

function identity(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.rows.classLayout(id);
    return layout !== null && layout.form.reference;
}

// A value projection only. Do not follow mutable aliases, handles, indices,
// captures or static roots. The caller checks both late reads and cleanups.
function constantSource(program: Program, code: Verified, place: PlaceId): boolean {
    const field = code.body.rows.places.at(place);
    const root = field.root;
    if (!is<Id<Slot>>(root) || field.steps.count === 0 || field.steps.count > 2) return false;
    const slot = code.body.rows.slots.at(root);
    if (!is<InputSlot>(slot.role) || !slot.content.read() || identity(program, slot.type)) return false;
    if (field.steps.count === 2 && !is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(field.steps, 0)))) return false;
    const last = code.body.rows.steps.at(code.body.rows.pool.at(field.steps, field.steps.count - 1));
    if (!is<FieldStep | ArmStep>(last)) return false;
    if (is<FieldStep>(last) && !fieldAt(program, slot.type, last.position).content.owned()) return false;
    const kind = program.types.kind(field.type);
    return kind.same(kindString) || kind.same(kindRecord) || kind.same(kindUnion) || (kind.same(kindNominal) && !identity(program, field.type));
}

// Non-call projections may supply comparisons and immutable names.
// Borrow blocks this path, so call inputs always require the spare bit.
class Uses {
    compared: Set<uint32>;
    consumed: Set<uint32>;
    blocked: Set<uint32>;
    names: Map<uint32, uint32>;
    constructor(plan: Plan) {
        this.compared = new Set<uint32>();
        this.blocked = new Set<uint32>();
        this.names = new Map<uint32, uint32>();
        const code: borrow<Verified> = plan.code;
        this.consumed = new Set<uint32>();
        let inputs = new Inputs();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (is<Copy | Test>(op)) continue;
            if (is<Compare>(op)) {
                inputs.read(code.body.rows, op);
                for (let i: uint32 = 0; i < inputs.count(); i += 1) this.compared.add(inputs.at(i).slot.position);
                continue;
            }
            // An owned widening takes its source to install a different CLR layout.
            if (is<Widen>(op) && code.body.rows.slots.at(op.result).content.owned()) {
                const source = op.value;
                if (is<Id<Slot>>(source)) this.consumed.add(source.position);
            }
            if (is<Write>(op)) {
                const name = wholeSlot(code.body.rows, op.place);
                const value = op.value;
                if (name !== null && is<Id<Slot>>(value)) {
                    const slot = code.body.rows.slots.at(name);
                    const role = slot.role;
                    if (is<SlotUse>(role) && role.same(constantSlot) && slot.content.owned() &&
                        isTemporary(code.body.rows.slots.at(value)) && slot.type.same(code.body.rows.slots.at(value).type)) {
                        this.names.set(value.position, name.position);
                        continue;
                    }
                }
            }
            inputs.read(code.body.rows, op);
            for (let i: uint32 = 0; i < inputs.count(); i += 1) this.blocked.add(inputs.at(i).slot.position);
        }
    }
}

function mark(routine: mut<Routine>, index: uint32): void {
    const slot = routine.slots[index];
    routine.slots[index] = new Variable(slot.type, "in ", slot.scope);
    routine.lent.add(index);
}

export function lendReads(plan: Plan, routine: mut<Routine>): void {
    // A CLR byref cannot live in a stored frame.
    if (routine.outcome !== null) return;
    const code: borrow<Verified> = plan.code;
    let uses: Uses | null = null;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (!is<Copy>(op) || op.written) continue;
        const index = op.result.position;
        // Plain bits already pass without a claim. A UnionLoan descriptor
        // is not a reference to a whole union cell.
        if (!routine.slots[index].type.storage()) continue;
        const place = placeValue(plan.shapes, code.body.rows, op.place);
        if (place === null || place.descriptor) continue;
        if (uses === null) uses = new Uses(plan);
        if (code.facts.spare.at(id)) {
            if (!uses.consumed.has(index)) mark(routine, index);
            continue;
        }
        const name = uses.names.get(index);
        if (uses.blocked.has(index)) continue;
        if (name === null ? !uses.compared.has(index) : uses.blocked.has(name)) continue;
        const slot = code.body.rows.slots.at(op.result);
        if (!isTemporary(slot) || plan.program.rows.cleanup(slot.type) !== null || !constantSource(plan.program, code, op.place)) continue;
        if (name !== null) mark(routine, name);
        mark(routine, index);
    }
}

export function bindRead(item: mut<Assign>, routine: Routine): void {
    const target: borrow<Reference | null> = item.target;
    if (target === null || !routine.lent.has(target.slot)) return;
    if (!is<Reference>(item.value)) throw new Error("Expected a projected value");
    item.value.retain = false;
    item.value.take = false;
    item.bind = true;
    item.install = false;
}
