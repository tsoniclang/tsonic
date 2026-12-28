import { End, Transfer, Put, Slide, Storage, Take, Append, AppendOwned, Clear, Insert, ListAction, MachineTarget, Pop, Push, Remove, Resize, Swap } from "./machine.js";
import { AtomicOrders, PendingOrders, type OrderChoice } from "../../types/builtins/orders.js";
import { addElements, type BuiltIn, builtClear, clearElements, type ElementUse, popElement, removeElement,
    resizeElements, swapElements } from "../../types/builtins/operations.js";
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

// The element effects and the source or destination affected as a whole.
export class ElementAccess implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly use: ElementUse;
    readonly clears: boolean;
    readonly spreads: boolean;

    constructor(type: TypeId, use: ElementUse, clears: boolean, spreads: boolean) {
        this.type = type;
        this.use = use;
        this.clears = clears;
        this.spreads = spreads;
    }
}

export function elementUse(target: Target): ElementAccess | null {
    if (is<MachineTarget>(target)) {
        const op = target.operation;
        if (is<Storage>(op)) {
            const action = op.action;
            if (is<Put>(action)) return new ElementAccess(target.type, addElements, false, false);
            if (is<Transfer>(action)) return new ElementAccess(target.type, addElements, false, true);
            if (is<Take>(action)) return new ElementAccess(target.type, removeElement, false, false);
            if (is<End>(action)) return new ElementAccess(target.type, clearElements, false, false);
            if (is<Slide>(action)) return new ElementAccess(target.type, swapElements, false, false);
            return null;
        }
        if (!is<ListAction>(op)) return null;
        const action = op.action;
        const type = target.type;
        if (is<Push | Insert>(action)) return new ElementAccess(type, addElements, false, false);
        if (is<Append | AppendOwned>(action)) return new ElementAccess(type, addElements, false, true);
        if (is<Pop>(action)) return new ElementAccess(type, popElement, false, false);
        if (is<Remove>(action)) return new ElementAccess(type, removeElement, false, false);
        if (is<Swap>(action)) return new ElementAccess(type, swapElements, false, false);
        if (is<Clear>(action)) return new ElementAccess(type, clearElements, true, false);
        if (is<Resize>(action)) return new ElementAccess(type, resizeElements, false, false);
        return null;
    }
    if (!is<BuiltInTarget>(target)) return null;
    const use = target.operation.effect.elements;
    if (!use.adds && !use.takes && !use.releases && !use.mixes) return null;
    return new ElementAccess(target.type, use, target.operation.same(builtClear), false);
}
