import type { TypeRange, TypeId } from "../types/type-rows.js";
import type { Id } from "../base/id.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import type { DeclarationId } from "../names/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { BodyId, ExternalId, ExternalKey, InstanceId, InstanceKey } from "./key.js";
import type { Taken } from "./place.js";
import type { Run } from "./run.js";
import type { SlotId } from "./slot.js";

// The function at this position of the interface of the first input.
export class SlotTarget implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
}

// A function value. It was read before the inputs were evaluated. `known` is the function that it is known to be.
export class ValueTarget implements ImplicitlyCopyable {
    readonly callee: Taken;
    readonly known: BodyId | ExternalId | null;

    constructor(callee: Taken, known: BodyId | ExternalId | null) {
        this.callee = callee;
        this.known = known;
    }
}

// What an operation does with the elements of the list that is its first input.
class ElementUse implements ImplicitlyCopyable {
    // The last input goes into an element.
    readonly adds: boolean;
    // The result was an element.
    readonly takes: boolean;
    // Some elements are released when the operation has ended.
    readonly releases: boolean;

    constructor(adds: boolean, takes: boolean, releases: boolean) {
        this.adds = adds;
        this.takes = takes;
        this.releases = releases;
    }
}

export type { ElementUse };

const noElements = new ElementUse(false, false, false);

class BuiltIn implements ImplicitlyCopyable {
    readonly label: string;
    // Whether the inputs go into new shared storage.
    readonly stores: boolean;
    readonly elements: ElementUse;

    constructor(label: string, stores: boolean, elements: ElementUse) {
        this.label = label;
        this.stores = stores;
        this.elements = elements;
    }

    same(other: BuiltIn): boolean { return this.label === other.label; }
}

export type { BuiltIn };

export const builtShared = new BuiltIn("create Shared", true, noElements);
export const builtAtomic = new BuiltIn("create Atomic", true, noElements);
export const builtMutex = new BuiltIn("create Mutex", true, noElements);
export const builtError = new BuiltIn("create Error", false, noElements);
export const builtErrorText = new BuiltIn("error text", false, noElements);
export const builtWeaken = new BuiltIn("weaken", false, noElements);
export const builtUpgrade = new BuiltIn("upgrade", false, noElements);
export const builtLoad = new BuiltIn("load", false, noElements);
export const builtStore = new BuiltIn("store", false, noElements);
export const builtLock = new BuiltIn("lock", false, noElements);
export const builtCount = new BuiltIn("count", false, noElements);
export const builtAdd = new BuiltIn("add", false, new ElementUse(true, false, false));
export const builtPop = new BuiltIn("pop", false, new ElementUse(false, true, false));
export const builtRemove = new BuiltIn("remove", false, new ElementUse(false, true, false));
export const builtClear = new BuiltIn("clear", false, new ElementUse(false, false, true));
export const builtReserve = new BuiltIn("reserve", false, noElements);
export const builtResize = new BuiltIn("resize", false, new ElementUse(true, false, true));

// `type` is the resource or the list, for example `Shared<Item>`.
export class BuiltInTarget implements ImplicitlyCopyable {
    readonly operation: BuiltIn;
    readonly type: TypeId;

    constructor(operation: BuiltIn, type: TypeId) {
        this.operation = operation;
        this.type = type;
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

    constructor(fragment: NodeId) { this.fragment = fragment; }
}

// Only templates contain an open target. `instances` replaces it.
export type OpenTarget = RequirementTarget | EvaluationTarget;
export type Target = InstanceId | ExternalId | SlotTarget | ValueTarget | BuiltInTarget | OpenTarget;

// The body that the call surely runs. Null if it is not known, or if the function has none.
export function bodyOfTarget(target: Target): BodyId | null {
    if (is<Id<InstanceKey>>(target)) return target;
    if (!is<ValueTarget>(target)) return null;
    const known = target.known;
    return is<Id<ExternalKey>>(known) ? null : known;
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

// The operation, if it does something with the elements of a list. Its first input is the loan of the list.
export function elementUse(target: Target): BuiltInTarget | null {
    if (!is<BuiltInTarget>(target)) return null;
    const use = target.operation.elements;
    return use.adds || use.takes || use.releases ? target : null;
}
