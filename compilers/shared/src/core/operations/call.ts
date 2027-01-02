import {
    storageEnd,
    storageTransfer,
    storagePut,
    storageSlide,
    Storage,
    storageTake,
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    ListAction,
    MachineTarget,
    listPop,
    listPush,
    listRemove,
    Resize,
    listSwap,
} from "./machine.js";
import {
    addElements,
    clearElements,
    type ElementUse,
    popElement,
    removeElement,
    resizeElements,
    swapElements,
} from "../../types/builtins/operations.js";
import type { Types } from "../../types/formation/formation.js";
import { insideAt } from "../../types/domains/domains.js";
import type { PassingMode, TypeRange, TypeId } from "../../types/rows/type-rows.js";
import type { Id } from "../../base/identity/id.js";
import { move, type owned, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BodyId, ExternalId, ExternalKey, InstanceId, InstanceKey } from "../storage/key.js";
import type { Taken } from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

// The function at this position of the interface of the first input.
export class SlotTarget implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

// A function value. It was read before the inputs were evaluated. `known` is the function that it is known to be, or the place of
// the `code` that makes it.
export class ValueTarget implements ImplicitlyCopyable {
    readonly callee: Taken;
    readonly known: BodyId | ExternalId | EvaluationTarget | null;
    // Invocation consumes a once function or borrows a repeatable one.
    readonly mode: PassingMode;

    constructor(callee: Taken, known: BodyId | ExternalId | EvaluationTarget | null, mode: PassingMode) {
        this.mode = mode;
        this.callee = callee;
        this.known = known;
    }
}

// Only a template asks for an explicit copy by type. The closed operation is a Copy or an ordinary Call.
export class CopyTarget implements ImplicitlyCopyable {
    readonly converting: boolean;
    readonly type: TypeId;

    constructor(type: TypeId, converting: boolean) {
        this.converting = converting;
        this.type = type;
    }
}

// A member that a constraint promises for an open type.
export class RequirementTarget implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly requirement: DeclarationId;
    readonly actuals: TypeRange;
    readonly head: TypeId | NodeId;
    readonly signature: TypeId;

    constructor(
        owner: TypeId,
        requirement: DeclarationId,
        actuals: TypeRange,
        head: TypeId | NodeId,
        signature: TypeId,
    ) {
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
export type OpenTarget = RequirementTarget | EvaluationTarget | CopyTarget;
export type Target = InstanceId | ExternalId | SlotTarget | ValueTarget | MachineTarget | OpenTarget;

// What an instance or an answer still has to decide about the call: its target, or the function that its value is known to be.
export function openTarget(target: Target): OpenTarget | null {
    if (is<OpenTarget>(target)) {
        return target;
    }
    if (!is<ValueTarget>(target)) {
        return null;
    }
    const known = target.known;
    return is<EvaluationTarget>(known) ? known : null;
}

// The body that the call surely runs. Null if it is not known, or if the function has none.
export function bodyOfTarget(target: Target): BodyId | null {
    if (is<Id<InstanceKey>>(target)) {
        return target;
    }
    if (!is<ValueTarget>(target)) {
        return null;
    }
    const known = target.known;
    return is<Id<ExternalKey> | EvaluationTarget>(known) ? null : known;
}

// The external operation that the call surely runs.
export function externalOfTarget(target: Target): ExternalId | null {
    if (is<Id<ExternalKey>>(target)) {
        return target;
    }
    if (!is<ValueTarget>(target)) {
        return null;
    }
    const known = target.known;
    return is<Id<ExternalKey>>(known) ? known : null;
}

// The receiver is the first input. A slot in `inputs` holds a value or a loan, as the target asks.
export class Call implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly target: Target;
    readonly inputs: Run<Taken, BodyPool>;

    constructor(result: SlotId | null, target: owned<Target>, inputs: Run<Taken, BodyPool>) {
        this.result = result;
        this.target = move(target);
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
    return is<MachineTarget>(target) ? machineElementUse(target) : null;
}

export function machineElementUse(target: MachineTarget): ElementAccess | null {
    const op = target.operation;
    if (is<Storage>(op)) {
        const action = op.action;
        if (storagePut.same(action)) {
            return new ElementAccess(target.type, addElements, false, false);
        }
        if (storageTransfer.same(action)) {
            return new ElementAccess(target.type, addElements, false, true);
        }
        if (storageTake.same(action)) {
            return new ElementAccess(target.type, removeElement, false, false);
        }
        if (storageEnd.same(action)) {
            return new ElementAccess(target.type, clearElements, false, false);
        }
        if (storageSlide.same(action)) {
            return new ElementAccess(target.type, swapElements, false, false);
        }
        return null;
    }
    if (!is<ListAction>(op)) {
        return null;
    }
    const action = op.action;
    const type = target.type;
    if (listPush.same(action) || listInsert.same(action)) {
        return new ElementAccess(type, addElements, false, false);
    }
    if (listAppend.same(action) || listAppendOwned.same(action)) {
        return new ElementAccess(type, addElements, false, true);
    }
    if (listPop.same(action)) {
        return new ElementAccess(type, popElement, false, false);
    }
    if (listRemove.same(action)) {
        return new ElementAccess(type, removeElement, false, false);
    }
    if (listSwap.same(action)) {
        return new ElementAccess(type, swapElements, false, false);
    }
    if (listClear.same(action)) {
        return new ElementAccess(type, clearElements, true, false);
    }
    if (is<Resize>(action)) {
        return new ElementAccess(type, resizeElements, false, false);
    }
    return null;
}

// The call itself releases these values, even when it only borrows the collection.
export function releasedElement(types: Types, operation: Target): TypeId | null {
    const target = elementUse(operation);
    if (target === null || !target.use.releases) {
        return null;
    }
    const at = insideAt(types.kind(target.type));
    return at === null ? null : types.argument(target.type, at);
}
