/** [lld]
 * Owns: Calls and selected targets, including unresolved template calls
 * An unresolved operator target occurs only in a template. Its requirement identifies the
 * operation and instantiated signature. Keep two ordered reads, the output slot, site and
 * failure route. Closing it yields an ordinary calculation, string join or selected static call.
 * Excludes: selection
 * Use RequirementTarget for every supplied member including arithmetic and static
 * members. The owner is the normalized subject, the requirement is the declared member,
 * and head locates the assumption. Its signature fixes whether a receiver is present.
 * There is no distinct target for a binary interface or constructor method.
 */

import { design } from "../../design.js";
import { MachineTarget } from "./machine.js";
import { type ElementUse } from "../../types/builtins/operations.js";
import type { Types } from "../../types/formation/formation.js";
import type { PassingMode, TypeRange, TypeId } from "../../types/rows/type-rows.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BodyId, ExternalId, InstanceId } from "../storage/key.js";
import type { Taken } from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

export class SlotTarget implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

/** [lld] Carry the checked callee mode through relocation and closure without consulting the supplier. A joined mutable choice can have a read-only selection while the invocation remains exclusive. */
export class ValueTarget implements ImplicitlyCopyable {
    readonly callee: Taken;
    readonly known: BodyId | ExternalId | EvaluationTarget | null;
    readonly mode: PassingMode;

    constructor(callee: Taken, known: BodyId | ExternalId | EvaluationTarget | null, mode: PassingMode) {
        design();
    }
}

export class CopyTarget implements ImplicitlyCopyable {
    readonly converting: boolean;
    readonly type: TypeId;

    constructor(type: TypeId, converting: boolean) {
        design();
    }
}

// [lld] A condition selects an applied interface TypeId. A finite scalar
// [lld] dispatch uses its existing choice site. Never equate their id spaces.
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
        design();
    }
}

export class EvaluationTarget implements ImplicitlyCopyable {
    readonly fragment: NodeId;
    readonly made: boolean;

    constructor(fragment: NodeId, made: boolean) {
        design();
    }
}

export type OpenTarget = RequirementTarget | EvaluationTarget | CopyTarget;
export type Target = InstanceId | ExternalId | SlotTarget | ValueTarget | MachineTarget | OpenTarget;

export function openTarget(target: Target): OpenTarget | null {
    design();
}

export function bodyOfTarget(target: Target): BodyId | null {
    design();
}

export function externalOfTarget(target: Target): ExternalId | null {
    design();
}

export class Call implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly target: Target;
    readonly inputs: Run<Taken, BodyPool>;

    constructor(result: SlotId | null, target: owned<Target>, inputs: Run<Taken, BodyPool>) {
        design();
    }
}

export class ElementAccess implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly use: ElementUse;
    readonly clears: boolean;
    readonly spreads: boolean;

    constructor(type: TypeId, use: ElementUse, clears: boolean, spreads: boolean) {
        design();
    }
}

export function machineElementUse(target: MachineTarget): ElementAccess | null {
    design();
}

export function elementUse(target: Target): ElementAccess | null {
    design();
}

/** [lld]
 * Read the element released by the operation of a call even when it borrows the collection. Both checked calls and open machine targets use this rule.
 * Use the operation's element access and the collection's element argument.
 * Return null when the operation has no element release.
 */
export function releasedElement(types: Types, operation: Target): TypeId | null {
    design();
}
