import type { ClassLayout } from "@core/storage/layout";
import type { BodyRows } from "@core/bodies/body";
import { fieldAt } from "../../layout/class.js";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Borrow, Copy } from "@core/operations/transfer";
import type { InstanceKey } from "@core/storage/key";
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
import { kindBoolean, kindString, kindNominal, kindRecord, kindUnion } from "@types/domains/domains";

function identity(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.rows.classLayout(id);
    return layout !== null && layout.form.reference;
}

// A value projection only. Do not follow mutable aliases, handles, indices,
// captures or static roots. The caller checks both late reads and cleanups.
function projection(program: Program, code: Verified, place: PlaceId): boolean {
    const field = code.body.rows.places.at(place);
    const root = field.root;
    if (!is<Id<Slot>>(root) || field.steps.count === 0 || field.steps.count > 2) return false;
    const slot = code.body.rows.slots.at(root);
    if (slot.content.mutable() || identity(program, slot.type)) return false;
    if (field.steps.count === 2 && !is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(field.steps, 0)))) return false;
    const last = code.body.rows.steps.at(code.body.rows.pool.at(field.steps, field.steps.count - 1));
    if (!is<FieldStep | ArmStep>(last)) return false;
    if (is<FieldStep>(last) && !fieldAt(program, slot.type, last.position).content.owned()) return false;
    const kind = program.types.kind(field.type);
    return kind.same(kindString) || kind.same(kindRecord) || kind.same(kindUnion) || (kind.same(kindNominal) && !identity(program, field.type));
}

// Only verified direct synchronous scalar calls with a temporary loan. Read inputs
// cannot retain a loan in an owned scalar result or write through another
// argument. Indirect and native calls have separate lifetime contracts.
function scalarReader(program: Program, code: Verified, call: Call, loan: Borrow): boolean {
    const target = call.target;
    if (!is<Id<InstanceKey>>(target)) return false;
    const instance = program.rows.instances.at(target);
    if (instance.form.waits || instance.form.yields) return false;
    const signature = instance.signature;
    if (!signature.content.owned() || program.types.binding(signature.origins).count() !== 0) return false;
    const result = program.types.kind(signature.result);
    if (!result.numeric() && !result.same(kindBoolean)) return false;
    if (call.inputs.count !== signature.inputs.count) return false;
    let used = false;
    for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
        const parameter = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        if (!parameter.content.read()) return false;
        const input = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, i));
        if (is<Id<Slot>>(input) && input.same(loan.result)) used = true;
    }
    return used;
}

// Only a read input is stable for a whole invocation. A derived constant
// may in turn supply a narrowed arm. Do not extend an owned root's lifetime.
function readInput(rows: BodyRows, root: Id<Slot>): boolean {
    const source = rows.slots.at(root);
    return is<InputSlot>(source.role) && source.content.read();
}

// An explicit loan can introduce a named descriptor instead of a copy.
// Follow only one direct projection and a single constant initializer.
function remember(plan: Plan, loans: mut<Set<uint32>>, op: Borrow | Write): void {
    const rows: borrow<BodyRows> = plan.code.body.rows;
    if (is<Borrow>(op)) {
        if (!op.access.read() || !isTemporary(rows.slots.at(op.result))) return;
        const root = rows.places.at(op.place).root;
        if (is<Id<Slot>>(root) && readInput(rows, root) && projection(plan.program, plan.code, op.place)) {
            loans.add(op.result.position);
        }
        return;
    }
    const value = op.value;
    if (!is<Id<Slot>>(value) || !loans.has(value.position)) return;
    const name = wholeSlot(rows, op.place);
    if (name === null) return;
    const slot = rows.slots.at(name);
    const role = slot.role;
    if (is<SlotUse>(role) && role.same(constantSlot) && slot.content.read()) loans.add(name.position);
}

function stable(plan: Plan, copy: Copy, routine: Routine, loans: Set<uint32>): boolean {
    const rows: borrow<BodyRows> = plan.code.body.rows;
    const root = rows.places.at(copy.place).root;
    if (copy.written || !is<Id<Slot>>(root) || !projection(plan.program, plan.code, copy.place)) return false;
    if (!routine.lent.has(root.position) && !loans.has(root.position) && !readInput(rows, root)) return false;
    const result = rows.slots.at(copy.result);
    if (!isTemporary(result) || plan.program.rows.cleanup(result.type) !== null) return false;
    const type = routine.slots[copy.result.position].type;
    return type.storage() && !type.indirect && !type.moveOnly && !type.separate;
}

// A loan used exactly once by a direct scalar reader can see the
// projection itself. Other consumers must keep their independent storage.
function readers(plan: Plan): Set<uint32> {
    let result = new Set<uint32>();
    const code: borrow<Verified> = plan.code;
    let loans = new Map<uint32, Borrow>();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (is<Borrow>(op) && op.access.read() && isTemporary(code.body.rows.slots.at(op.result))) {
            // Rebinding the existing ref does not move a read. A temporary
            // consumed by the very next call stays in place even when the
            // shared late-read rule cannot nest the argument expression.
            const next = plan.outline.following(code.body.rows, id);
            if (next !== null && code.reached(next)) {
                const call: borrow<Operation> = code.body.rows.operations.at(next).operation;
                if (is<Call>(call) && scalarReader(plan.program, code, call, op)) result.add(op.result.position);
            }
            if (plan.nesting.nests(op.result)) loans.set(op.result.position, op);
        }
        if (!is<Call>(op)) continue;
        for (let i: uint32 = 0; i < op.inputs.count; i += 1) {
            const input = code.body.rows.taken.at(code.body.rows.pool.at(op.inputs, i));
            if (!is<Id<Slot>>(input)) continue;
            const loan = loans.get(input.position);
            if (loan !== null && scalarReader(plan.program, code, op, loan)) result.add(input.position);
        }
    }
    return move(result);
}

class Uses {
    blocked: Set<uint32>;
    names: Map<uint32, uint32>;
    constructor(plan: Plan) {
        this.blocked = new Set<uint32>();
        this.names = new Map<uint32, uint32>();
        const code: borrow<Verified> = plan.code;
        const calls = readers(plan);
        let inputs = new Inputs();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (is<Copy | Test | Compare>(op)) continue;
            if (is<Borrow>(op) && calls.has(op.result.position)) continue;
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
    if (routine.outcome !== null) return;
    const code: borrow<Verified> = plan.code;
    let uses: Uses | null = null;
    let loans = new Set<uint32>();
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
        if (is<Borrow | Write>(op)) remember(plan, loans, op);
        if (!is<Copy>(op) || !stable(plan, op, routine, loans)) continue;
        if (uses === null) uses = new Uses(plan);
        const index = op.result.position;
        if (uses.blocked.has(index)) continue;
        const name = uses.names.get(index);
        if (name !== null) {
            if (uses.blocked.has(name)) continue;
            mark(routine, name);
        }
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
