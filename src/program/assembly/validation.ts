import { Id } from "../../base/identity/id.js";
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { AggregateConstant, type Constant, FilledConstant } from "../../core/storage/constant.js";
import type { Delivery } from "../../core/storage/delivery.js";
import type { ClosureKey, DeliveryKey, InstanceKey } from "../../core/storage/key.js";
import type { InterfaceLayout } from "../../core/storage/layout.js";
import type { CallSignature } from "../../core/storage/signature.js";
import { type borrow, is, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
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
// All modes, the other input types and the complete result contract agree.
export function matchesRequirement(rows: ProgramRows, seen: TypeId, concrete: TypeId,
    required: CallSignature, actual: CallSignature): boolean {
    if (!required.receiver || !actual.receiver || required.inputs.count === 0) return false;
    if (required.inputs.count !== actual.inputs.count || !required.result.same(actual.result)) return false;
    if (!required.content.same(actual.content) || !required.origins.same(actual.origins)) return false;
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

function validDelivery(program: Program, delivery: Delivery): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    const layout: borrow<InterfaceLayout | null> = rows.interfaceLayout(delivery.seen);
    if (layout === null || layout.requirements.count !== delivery.functions.count) return false;
    const functions = delivery.functions;
    for (let i: uint32 = 0; i < functions.count; i += 1) {
        const id = rows.pool.at(functions, i);
        const required = rows.requirements.at(rows.pool.at(layout.requirements, i)).signature;
        if (!matchesRequirement(rows, delivery.seen, delivery.concrete, required, rows.instances.at(id).signature)) return false;
    }
    return true;
}

export function validateProgram(program: Program): boolean {
    const rows: borrow<ProgramRows> = program.rows;
    if (!validValueGraph(rows)) return false;
    for (let i: uint32 = 0; i < rows.deliveries.count(); i += 1) {
        if (!validDelivery(program, rows.deliveries.at(new Id<DeliveryKey>(i)))) return false;
    }
    for (let i: uint32 = 0; i < rows.instances.count(); i += 1) {
        const instance = rows.instances.at(new Id<InstanceKey>(i));
        const receiver = instance.form.receiver;
        if (receiver !== null && !instance.code.body.rows.slots.at(receiver).type.same(instance.signature.result)) return false;
        if (!validateBody(instance.code)) return false;
    }
    for (let i: uint32 = 0; i < rows.closures.count(); i += 1) {
        if (!validateBody(rows.closures.at(new Id<ClosureKey>(i)).code)) return false;
    }
    return true;
}
