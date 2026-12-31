/** [lld]
 * Owns: `TypeContents`: what a value of a closed type contains, and the groups of types that contain each other
 * A type-only exposure has an ArgumentPart with no passing mode. Stored arguments and
 * pending deliveries have owned edges. Absent arguments have no edge.
 */

import { design } from "../../design.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { type Call } from "../../core/operations/call.js";
import type { ClosureId, DeliveryId, InstanceId } from "../../core/storage/key.js";
import { type ConstantId } from "../../core/storage/constant.js";
import { type Requirement } from "../../core/storage/layout.js";
import { type owned, type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Types } from "../../types/formation/formation.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";

export class FieldPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class ArmPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class ArgumentPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class DeliveryPart implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

export class InputPart implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly requirement: Id<Requirement> | null;

    constructor(position: uint32, requirement: Id<Requirement> | null) {
        design();
    }
}

export class ResultPart implements ImplicitlyCopyable {
    readonly requirement: Id<Requirement> | null;

    constructor(requirement: Id<Requirement> | null) {
        design();
    }
}

export class ImplementationPart implements ImplicitlyCopyable {
    readonly delivery: DeliveryId;

    constructor(delivery: DeliveryId) {
        design();
    }
}

export class CapturePart implements ImplicitlyCopyable {
    readonly closure: ClosureId;
    readonly position: uint32;

    constructor(closure: ClosureId, position: uint32) {
        design();
    }
}

export type PartPath =
    FieldPart | ArmPart | ArgumentPart | DeliveryPart | InputPart | ResultPart | ImplementationPart | CapturePart;

export class TypeEdge implements ImplicitlyCopyable {
    readonly path: PartPath;
    readonly type: TypeId;
    readonly owned: boolean;
    readonly inline: boolean;
    readonly support: boolean;
    readonly signature: boolean;
    readonly exposure: boolean;
    /** [lld]
     * Use each field's declared content, including structural records whose
     * closed layout comes from Types.fieldAccess. A read or mutable field
     * supplies support and cannot own or inline its referent. Union arms
     * carry their value by ownership.
     */
    readonly access: PassingMode | null;

    constructor(path: owned<PartPath>, type: TypeId, access: PassingMode | null, inline: boolean, signature: boolean) {
        design();
    }
}

export class TypeContents {
    constructor(program: Program) {
        design();
    }

    first(type: TypeId): uint32 {
        design();
    }
    next(cursor: uint32): uint32 {
        design();
    }
    edge(cursor: uint32): TypeEdge {
        design();
    }
    reads(type: TypeId): boolean {
        design();
    }
    changes(type: TypeId): boolean {
        design();
    }
    containsLoan(type: TypeId): boolean {
        design();
    }
    /** [lld]
     * True for types built exclusively from plain scalar values, text, absence,
     * ordinary value fields and union arms. Propagate non-value leaves through
     * the existing owned containment graph. Exclude opaque, reference and
     * recursive storage, stored loans and any release duty.
     */
    valueOnly(type: TypeId): boolean {
        design();
    }
    functions(type: TypeId): boolean {
        design();
    }
    interfaces(type: TypeId): boolean {
        design();
    }
    /** [lld]
     * Seed the declaring class when any field is restricted. Propagate once
     * through the existing owned contents graph, including cycles. Include
     * the type itself. Borrowing an object does not incorporate its state.
     */
    hasRestrictedField(type: TypeId): boolean {
        design();
    }
    /** [lld]
     * On the same graph include a declared cleanup hook at the type or at
     * any owned descendant. An infallible hook counts. Structural teardown
     * alone, native layout and the reachability of a call do not seed a hook.
     */
    hasExplicitHook(type: TypeId): boolean {
        design();
    }
    directDuty(type: TypeId): boolean {
        design();
    }
    directVisible(type: TypeId): boolean {
        design();
    }
    directFailure(type: TypeId): boolean {
        design();
    }
    finish(type: TypeId): boolean {
        design();
    }
    visible(type: TypeId): boolean {
        design();
    }
    fallibleHook(type: TypeId): InstanceId | null {
        design();
    }
    hookThrows(type: TypeId): boolean {
        design();
    }
    throws(type: TypeId): boolean {
        design();
    }
    group(type: TypeId): uint32 | null {
        design();
    }
    owned(): borrow<Graph> {
        design();
    }
    named(): borrow<Graph> {
        design();
    }
    exposure(): borrow<Graph> {
        design();
    }
}

/** [lld]
 * Unwrap the single component of a union constant and select the arm
 * by storedType. A string and two different checked text types can all
 * hold the same text. Never select by their common representation.
 */
export function activeType(program: Program, type: TypeId, value: ConstantId): TypeId | null {
    design();
}

// [lld] True for a native handle that is Copy. Its release never ends the stored arguments.
export function copiedHandle(program: Program, type: TypeId): boolean {
    design();
}

export function optionalPayload(program: Program, type: TypeId): TypeId | null {
    design();
}

export function bindingType(program: Program, type: TypeId, path: List<uint32>): TypeId | null {
    design();
}

export function releasedElement(types: Types, call: Call): TypeId | null {
    design();
}
