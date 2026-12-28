import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyForm } from "@core/bodies/function";
import { neverFails, type Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import { BuiltInTarget, Call, SlotTarget, ValueTarget } from "@core/operations/call";
import { CallableConstant, type Constant } from "@core/storage/constant";
import type { DeliveryKey, InstanceKey } from "@core/storage/key";
import type { Requirement } from "@core/storage/layout";
import type { Taken } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { TypeId } from "@types/rows/type-rows";

export function callableType(program: Program, code: Verified, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) return code.body.slot(value).type;
    const fn = program.value(value);
    return is<CallableConstant>(fn) ? fn.type : null;
}

function plainStart(form: BodyForm, code: Verified): boolean {
    if (form.yields) return true;
    return !form.waits && code.effect().same(neverFails);
}

// Zero has no evidence. One has only plain deliveries. Two cannot become plain again.
function observe(rows: mut<Uint32Vector>, position: uint32, plain: boolean): void {
    if (!plain) rows.replace(position, 2);
    else if (rows.at(position) === 0) rows.replace(position, 1);
}

function constants(program: Program, selection: Selection, arrows: mut<Uint32Vector>): void {
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const id = new Id<Constant>(i);
        if (!selection.index.constant(id)) continue;
        const row = program.value(id);
        if (!is<CallableConstant>(row) || selection.outside.crosses(row.type)) continue;
        const target = row.target;
        if (is<Id<InstanceKey>>(target)) {
            const fn = program.instance(target);
            observe(arrows, row.type.position, plainStart(fn.form, fn.code));
        } else observe(arrows, row.type.position, !program.external(target).rules.effects.mayFail);
    }
}

function closures(program: Program, selection: Selection, arrows: mut<Uint32Vector>): void {
    for (let i: uint32 = 0; i < selection.bodies.count; i += 1) {
        if (!selection.index.body(i)) continue;
        const code = selection.bodies.code(program, i);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<ClosureBuild>(op)) {
                const type = code.body.slot(op.result).type;
                if (selection.outside.crosses(type)) continue;
                const fn = program.closure(op.body);
                observe(arrows, type.position, plainStart(fn.form, fn.code));
            } else if (is<Call>(op)) {
                const target = op.target;
                if (!is<BuiltInTarget>(target) || !target.operation.effect.calls) continue;
                const last = code.body.taken(code.body.at(op.inputs, op.inputs.count - 1));
                const type = callableType(program, code, last);
                if (type !== null) observe(arrows, type.position, false);
            }
        }
    }
}

export class Deliveries {
    private readonly arrows: Uint32Vector;
    private readonly methods: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        let arrows = zeros(program.types.count());
        constants(program, selection, arrows);
        closures(program, selection, arrows);
        this.arrows = move(arrows);
        let methods = zeros(program.rows.requirements.count());
        for (let i: uint32 = 0; i < program.deliveries(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            if (!selection.index.delivery(id)) continue;
            const delivery = program.delivery(id);
            if (selection.outside.crosses(delivery.seen)) continue;
            for (let j: uint32 = 0; j < delivery.functions.count; j += 1) {
                const fn = program.instance(program.at(delivery.functions, j));
                const key = program.requirementAt(delivery.seen, j);
                observe(methods, key.position, plainStart(fn.form, fn.code));
            }
        }
        this.methods = move(methods);
    }

    arrow(type: TypeId): boolean { return this.arrows.at(type.position) === 1; }
    method(key: Id<Requirement>): boolean { return this.methods.at(key.position) === 1; }

    plain(program: Program, code: Verified, call: Call): boolean {
        const target = call.target;
        if (is<ValueTarget>(target)) {
            const type = callableType(program, code, target.callee);
            return type !== null && this.arrow(type);
        }
        if (!is<SlotTarget>(target)) return false;
        const receiver = code.body.taken(code.body.at(call.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return false;
        return this.method(program.requirementAt(code.body.slot(receiver).type, target.position));
    }
}
