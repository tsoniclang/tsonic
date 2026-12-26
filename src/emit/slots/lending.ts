import type { Instance } from "@core/bodies/function";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import type { Call } from "@core/operations/call";
import type { Borrow, Copy } from "@core/operations/transfer";
import type { InstanceKey } from "@core/storage/key";
import { type Place, ArmStep, FieldStep, TargetStep } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { type borrow, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindBoolean, kindNominal, kindRecord, kindUnion } from "@types/domains/domains";
import { identity } from "../../layout/class.js";

// A value projection only. Do not follow mutable aliases, handles, indices,
// captures or static roots. The caller checks both late reads and cleanups.
export function projection(program: Program, code: Verified, copy: Copy): boolean {
    const field: borrow<Place> = code.body.rows.places.at(copy.place);
    const root = field.root;
    if (!is<Id<Slot>>(root) || field.steps.count === 0 || field.steps.count > 2) return false;
    const slot: borrow<Slot> = code.body.rows.slots.at(root);
    if (slot.content.mutable() || identity(program, slot.type)) return false;
    if (field.steps.count === 2 && !is<TargetStep>(code.body.rows.steps.at(code.body.rows.pool.at(field.steps, 0)))) return false;
    const last = code.body.rows.steps.at(code.body.rows.pool.at(field.steps, field.steps.count - 1));
    if (!is<FieldStep | ArmStep>(last)) return false;
    const kind = program.types.kind(field.type);
    return kind.same(kindRecord) || kind.same(kindUnion) || (kind.same(kindNominal) && !identity(program, field.type));
}

// Only the immediately following verified synchronous call. Read inputs
// cannot retain a loan in an owned scalar result or write through another
// argument. Indirect and native calls have separate lifetime contracts.
export function scalarReader(program: Program, code: Verified, call: Call, loan: Borrow): boolean {
    const target = call.target;
    if (!is<Id<InstanceKey>>(target)) return false;
    const instance: borrow<Instance> = program.rows.instances.at(target);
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
