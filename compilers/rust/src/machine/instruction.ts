import { carrierBlock, carrierUnsafeCell, type Carrier } from "@types/rows/carrier";
import {
    Atomic,
    cloneOf,
    validMachineShape,
    validWord,
    type MachineOp,
    type MachineTarget,
} from "@core/operations/machine";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Kind } from "@types/domains/domains";

import { atomicName } from "../layout/shape.js";
import type { Expression } from "../tree/expression.js";
import type { RoutineName } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import { Type } from "../tree/type.js";

// The pointer case supplies the native pointee, not another address wrapper.
export function representation(
    tree: mut<Tree>,
    row: Carrier,
    kind: Kind,
    element: Type,
    address: boolean,
): Type | null {
    if (carrierBlock.same(row.kind)) {
        return new Type("tsonic_runtime::machine::Block", tree.types.add(element), null, null);
    }
    if (carrierUnsafeCell.same(row.kind)) {
        return new Type("std::cell::UnsafeCell", tree.types.add(element), null, null);
    }
    return wordType(tree, kind, address ? element : null);
}

export function wordType(tree: mut<Tree>, kind: Kind, pointee: Type | null): Type | null {
    if (pointee !== null) {
        return new Type("std::sync::atomic::AtomicPtr", tree.types.add(pointee), null, null);
    }
    const name = atomicName(kind);
    return name === null ? null : new Type(name, null, null, null);
}

export class Element implements ImplicitlyCopyable {
    readonly carrier: Carrier | null;
    readonly kind: Kind;
    readonly address: boolean;
    readonly policy: uint32;

    readonly executor: boolean;
    constructor(carrier: Carrier | null, kind: Kind, address: boolean, policy: uint32, executor: boolean) {
        this.executor = executor;
        this.carrier = carrier;
        this.kind = kind;
        this.address = address;
        this.policy = policy;
    }
}

export class Growth implements ImplicitlyCopyable {
    readonly routine: RoutineName;
    readonly fails: boolean;
    readonly executor: boolean;

    readonly contract: boolean;

    constructor(routine: RoutineName, fails: boolean, executor: boolean, contract: boolean) {
        this.contract = contract;
        this.routine = routine;
        this.fails = fails;
        this.executor = executor;
    }
}

export class Instruction implements ImplicitlyCopyable {
    readonly operation: MachineOp;
    readonly inputs: Run<Expression>;
    readonly element: Element;
    readonly place: string;
    readonly growth: Growth | null;

    constructor(operation: MachineOp, inputs: Run<Expression>, element: Element, place: string, growth: Growth | null) {
        this.operation = operation;
        this.inputs = inputs;
        this.element = element;
        this.place = place;
        this.growth = growth;
    }
}

export function instruction(
    target: MachineTarget,
    inputs: Run<Expression>,
    element: Element,
    place: string,
    growth: Growth | null,
): Instruction | null {
    if (!validMachineShape(target, element.carrier, inputs.count)) {
        return null;
    }
    const op = target.operation;
    if (is<Atomic>(op) && !validWord(op, element.kind, element.address)) {
        return null;
    }
    if ((cloneOf(op) === null) !== (growth === null)) {
        return null;
    }
    return new Instruction(op, inputs, element, place, growth);
}
