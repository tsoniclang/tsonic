import type { MachineTarget } from "./machine.js";
import { AtomicOrders, PendingOrders, type OrderChoice } from "../../types/builtins/orders.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import type { TypeRange, TypeId } from "../../types/rows/type-rows.js";
import type { Id } from "../../base/identity/id.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BodyId, ExternalId, ExternalKey, InstanceId, InstanceKey } from "../storage/key.js";
import type { Taken } from "../storage/place.js";
import type { Run } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

// The function at this position of the interface of the first input.
export class SlotTarget implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
}

// A function value. It was read before the inputs were evaluated. `known` is the function that it is known to be, or the place of
// the `code` that makes it.
export class ValueTarget implements ImplicitlyCopyable {
    readonly callee: Taken;
    readonly known: BodyId | ExternalId | EvaluationTarget | null;
    // Invocation may change a capture even when the joined function position is read-only.
    readonly exclusive: boolean;

    constructor(callee: Taken, known: BodyId | ExternalId | EvaluationTarget | null, exclusive: boolean) {
        this.exclusive = exclusive;
        this.callee = callee;
        this.known = known;
    }
}

// `type` is the type that it works on, for example `Shared<Item>`, `int32[]` or `string`. `view` is what is known of the value
// that is replaced, or null. Only verify reads it.
export class BuiltInTarget implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly type: TypeId;
    readonly view: TypeId | null;

    readonly orders: AtomicOrders | null;
    // Only in an open template. Every closed atomic operation carries its resolved orders.
    readonly pending: PendingOrders | null;

    constructor(operation: BuiltIn, type: TypeId, view: TypeId | null, choice: OrderChoice | null) {
        this.orders = is<AtomicOrders>(choice) ? choice : null;
        this.pending = is<PendingOrders>(choice) ? choice : null;
        this.operation = operation;
        this.type = type;
        this.view = view;
    }
}

// A member that a constraint promises for an open type.
export class RequirementTarget implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly requirement: DeclarationId;
    readonly actuals: TypeRange;
    readonly head: NodeId;
    readonly signature: TypeId;

    constructor(owner: TypeId, requirement: DeclarationId, actuals: TypeRange, head: NodeId, signature: TypeId) {
        this.head = head;
        this.signature = signature;
        this.owner = owner;
        this.requirement = requirement;
        this.actuals = actuals;
    }
}

// A compile-time request whose answer depends on open types.
export class EvaluationTarget implements ImplicitlyCopyable {
    readonly fragment: NodeId;
    // The value is the function that `code` makes.
    readonly made: boolean;

    constructor(fragment: NodeId, made: boolean) {
        this.fragment = fragment;
        this.made = made;
    }
}

// Only templates contain an open target. `instances` replaces it. That of `code` also stands in a body that runs while the
// compiler runs, because no function is made there.
export type OpenTarget = RequirementTarget | EvaluationTarget;
export type Target = InstanceId | ExternalId | SlotTarget | ValueTarget | BuiltInTarget | MachineTarget | OpenTarget;

// What an instance or an answer still has to decide about the call: its target, or the function that its value is known to be.
export function openTarget(target: Target): OpenTarget | null {
    if (is<OpenTarget>(target)) return target;
    if (!is<ValueTarget>(target)) return null;
    const known = target.known;
    return is<EvaluationTarget>(known) ? known : null;
}

// The body that the call surely runs. Null if it is not known, or if the function has none.
export function bodyOfTarget(target: Target): BodyId | null {
    if (is<Id<InstanceKey>>(target)) return target;
    if (!is<ValueTarget>(target)) return null;
    const known = target.known;
    return is<Id<ExternalKey> | EvaluationTarget>(known) ? null : known;
}

// The external operation that the call surely runs.
export function externalOfTarget(target: Target): ExternalId | null {
    if (is<Id<ExternalKey>>(target)) return target;
    if (!is<ValueTarget>(target)) return null;
    const known = target.known;
    return is<Id<ExternalKey>>(known) ? known : null;
}

// The receiver is the first input. A slot in `inputs` holds a value or a loan, as the target asks.
export class Call implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly target: Target;
    readonly inputs: Run<Taken>;

    constructor(result: SlotId | null, target: Target, inputs: Run<Taken>) {
        this.result = result;
        this.target = target;
        this.inputs = inputs;
    }
}

// The operation, if it does something with the elements of a list, or of an array or a slice. Its first input is their loan.
export function elementUse(target: Target): BuiltInTarget | null {
    if (!is<BuiltInTarget>(target)) return null;
    const use = target.operation.effect.elements;
    return use.adds || use.takes || use.releases || use.mixes ? target : null;
}
