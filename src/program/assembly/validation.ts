import type { OperationId } from "../../core/operations/operation.js";
import { kindUnion } from "../../types/domains/domains.js";
import { type ConditionFacts } from "../../verify/places/conditions.js";
import { type Duty, dutyFinish, dutyNothing, dutyRelease } from "../../verify/state/evidence.js";
import { TypeContents } from "../types/type-contents.js";
import { zeros } from "../../base/identity/uint32-vector.js";
import { type BodyForm, terminalForm } from "../../core/bodies/function.js";
import { CaptureSlot, InputSlot, type Slot } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { retainedDuty, receiverDuty, localDuty, plainReceiver, marker } from "../../verify/checks/occupants.js";
import { replay } from "../../verify/checks/occupancy.js";
import { Id } from "../../base/identity/id.js";
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { AggregateConstant, type Constant, type ConstantId, ScalarConstant, FilledConstant } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { ClosureKey, DeliveryKey, ExternalKey, InstanceId, InstanceKey } from "../../core/storage/key.js";
import { type InterfaceLayout, NoEnd, Storage } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import { validateBody } from "../../verify/checks/coverage.js";
import type { Program, ProgramRows } from "../rows/program.js";

// Follow value containment. Recursive type references and callable
// references contribute no edges, and sharing a component is legal.
export function validValueGraph(rows: ProgramRows): boolean {
    const n = rows.constants.count();
    let graph = new Graph(n);
    for (let i: uint32 = 0; i < n; i += 1) {
        const value = rows.constants.at(new Id<Constant>(i));
        if (is<AggregateConstant>(value)) {
            for (let j: uint32 = 0; j < value.components.count; j += 1) {
                graph.connect(i, rows.pool.at(value.components, j).position);
            }
        } else if (is<FilledConstant>(value)) {
            let last: uint32 = 0;
            for (let j: uint32 = 0; j < value.changes.count; j += 1) {
                const change = rows.changes.at(rows.pool.at(value.changes, j));
                if (j !== 0 && change.position <= last) return false;
                graph.connect(i, change.value.position);
                last = change.position;
            }
        }
    }
    const circles = new Circles(graph);
    for (let i: uint32 = 0; i < n; i += 1) if (circles.of(i) !== null) return false;
    return true;
}

// Input zero changes type from the interface to its implementing type.
function matchesInputs(rows: ProgramRows, seen: TypeId, concrete: TypeId, required: CallSignature, actual: CallSignature): boolean {
    if (!required.receiver || required.inputs.count === 0 || required.inputs.count !== actual.inputs.count) return false;
    if (!required.result.same(actual.result) || !required.content.same(actual.content)) return false;
    for (let i: uint32 = 0; i < required.inputs.count; i += 1) {
        const a = rows.pool.at(required.inputs, i);
        const b = rows.pool.at(actual.inputs, i);
        const need = rows.inputs.at(a);
        const got = rows.inputs.at(b);
        if (!need.content.same(got.content)) return false;
        if (i === 0) {
            if (!need.type.same(seen) || !got.type.same(concrete)) return false;
        } else if (!need.type.same(got.type)) return false;
    }
    return true;
}

export function matchesRequirement(rows: ProgramRows, seen: TypeId, concrete: TypeId,
    required: CallSignature, actual: CallSignature): boolean {
    return actual.receiver && required.origins.same(actual.origins) && matchesInputs(rows, seen, concrete, required, actual);
}

export function matchesImplementation(program: Program, layout: InterfaceLayout, concrete: TypeId,
    position: uint32, id: InstanceId): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    const required = rows.requirements.at(rows.pool.at(layout.requirements, position)).signature;
    const target = program.instance(id);
    const actual = target.signature;
    if (actual.receiver) return matchesRequirement(rows, layout.type, concrete, required, actual);
    if (!program.module(program.site(layout.origin).module).language() || !program.module(program.site(target.origin).module).language()) return false;
    if (!matchesInputs(rows, layout.type, concrete, required, actual)) return false;
    return program.types.binding(required.origins).withExplicitReceiver(program.types.binding(actual.origins));
}

function validDelivery(program: Program, delivery: Delivery): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    const layout: borrow<InterfaceLayout | null> = rows.interfaceLayout(delivery.seen);
    if (layout === null || layout.requirements.count !== delivery.functions.count) return false;
    const functions = delivery.functions;
    for (let i: uint32 = 0; i < functions.count; i += 1) {
        const id = rows.pool.at(functions, i);
        if (!matchesImplementation(program, layout, delivery.concrete, i, id)) return false;
    }
    return true;
}

class ClosedConditions implements ConditionFacts {
    readonly program: borrow<Program, program>;
    readonly contents: borrow<TypeContents, contents>;
    readonly code: borrow<Verified, code>;
    constructor(program: Program, contents: TypeContents, code: Verified) {
        this.program = program;
        this.contents = contents;
        this.code = code;
    }
    completes(id: OperationId): boolean { return this.code.completes(id); }
    truth(id: ConstantId): boolean | null {
        const row = this.program.value(id);
        return is<ScalarConstant>(row) ? row.value.booleanValue() : null;
    }
    duty(type: TypeId): Duty {
        if (this.contents.finish(type)) return dutyFinish;
        return is<NoEnd>(this.program.cleanup(type)) ? dutyNothing : dutyRelease;
    }
    armCount(type: TypeId): uint32 {
        return this.program.types.kind(type).same(kindUnion) ? this.program.types.alternativeCount(type) : 0;
    }
    arm(type: TypeId, position: uint32): TypeId { return this.program.types.alternative(type, position); }
    narrows(type: TypeId): boolean {
        const count = this.armCount(type);
        for (let i: uint32 = 0; i < count; i += 1) if (this.duty(this.arm(type, i)).same(dutyNothing)) return true;
        return false;
    }
}

function validOwners(program: Program, code: Verified, form: BodyForm, contents: TypeContents): boolean {
    if (!validateBody(code)) return false;
    const receiver = form.receiver;
    const fields = receiver === null ? null : program.fieldsOf(code.body.slot(receiver).type);
    const base = code.body.slotCount();
    let duties = zeros(fields === null ? base : base + fields.count);
    if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            const own = field.content.owned() && !is<NoEnd>(program.cleanup(field.type));
            duties.replace(base + i, own ? localDuty : marker);
        }
    }
    const closed = new ClosedConditions(program, contents, code);
    let narrow = false;
    let any = false;
    for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
        const slot = code.body.slot(new Id<Slot>(i));
        if (!slot.content.same(ownedPassing) || is<NoEnd>(program.cleanup(slot.type))) continue;
        const role = slot.role;
        const terminal = form.same(terminalForm) && is<InputSlot>(role) && role.position === 0;
        const kept = terminal || is<CaptureSlot>(role);
        if (receiver !== null && receiver.position === i) {
            duties.replace(i, is<Storage>(program.cleanup(slot.type)) ? plainReceiver : receiverDuty);
        } else duties.replace(i, kept ? retainedDuty : localDuty);
        if (!narrow && closed.narrows(slot.type)) narrow = true;
        any = true;
    }
    return !any || replay(code, duties, form, narrow ? closed : null);
}

export function validateProgram(program: Program): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    if (!validValueGraph(rows)) return false;
    // The language declares ast for evaluation only. A user external can have the same spelling.
    for (let i: uint32 = 0; i < rows.externals.count(); i += 1) {
        if (program.module(rows.externals.at(new Id<ExternalKey>(i)).module).language()) return false;
    }
    const contents = new TypeContents(program);
    for (let i: uint32 = 0; i < rows.deliveries.count(); i += 1) {
        if (!validDelivery(program, rows.deliveries.at(new Id<DeliveryKey>(i)))) return false;
    }
    for (let i: uint32 = 0; i < rows.instances.count(); i += 1) {
        const instance = rows.instances.at(new Id<InstanceKey>(i));
        const receiver = instance.form.receiver;
        if (receiver !== null && !instance.code.body.rows.slots.at(receiver).type.same(instance.signature.result)) return false;
        if (!validOwners(program, instance.code, instance.form, contents)) return false;
    }
    for (let i: uint32 = 0; i < rows.closures.count(); i += 1) {
        const closure = rows.closures.at(new Id<ClosureKey>(i));
        if (!validOwners(program, closure.code, closure.form, contents)) return false;
    }
    return true;
}
