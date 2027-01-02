/** [lld] A concrete receiver with no change slots supplies empty positions for other, absent implementations. */
/** [lld] Join a named receiver with the read position it carries. Use that read origin on the view and all parts of its active subject, including its optional field. */
/** [lld] A read view that carries a record binds the change slots from the selected concrete place. Empty alternatives supply no writable origin. */
import type { Id } from "@base/identity/id";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "../../tree/type.js";
import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import { type Method, StructField } from "../../tree/item.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

/** [lld] In dispatch order generate an initializer per subject where two subjects carry mutable positions. */
export function receiverConstructors(
    link: mut<Link>,
    type: TypeId,
    fields: IdList<StructField>,
    methods: mut<IdList<Method>>,
): void {
    design();
}

export function receiverFields(
    link: mut<Link>,
    type: TypeId,
    fields: mut<IdList<StructField>>,
    codeName: string,
): void {
    design();
}

/** [lld] Build an interface read with the ordinary immutable loan of the chosen receiver. A branch can hold that receiver in a guarded local. Use a single receiver-field type for declaration and construction. Infer the pointer origin only in the absence of nested receiver loans. Otherwise specialize the interface and its optional slot by their declared storage parameters, retaining the selected pointer or span and the verified lifetime.
 * Declare receiver pointers with the shared mutable positions of the interface. Infer occupied positions from the active pointer. When two alternatives carry mutable positions, initialize only the selected payload and fill the other fields with absence.
 */
export function readView(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    value: ExpressionId,
    concrete: TypeId,
): ExpressionId {
    design();
}

/** [lld] Select the concrete place or span by original delivery number. Read an optional field only on the corresponding arm. A singleton needs no discriminant. */
export function subject(
    link: mut<Link>,
    input: ExpressionId,
    count: uint32,
    number: uint32,
    concrete: TypeId,
): ExpressionId {
    design();
}

export function readSubject(link: mut<Link>, count: uint32, number: uint32, concrete: TypeId): ExpressionId {
    design();
}

/** [lld] Construct the selected layout with the supplied code. When the only type parameter of an interface descriptor is the read origin, the pointer argument determines it. The owned allocation and the borrowed place each retain their actual origin. A tag-only function needs no payload. A capture-free value entering a layout with an environment uses the empty object. Carry an existing slice count when present. */
export function descriptor(
    link: mut<Link>,
    type: TypeId,
    code: ExpressionId,
    object: ExpressionId | null,
    count: ExpressionId | null,
): ExpressionId {
    design();
}

export function valueOf(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    count: ExpressionId | null,
): ExpressionId {
    design();
}

/** [lld] The origins of everything that an arrow captures as a loan. An arrow without a loan gives the static origin. */
export class CapturedOrigins implements ImplicitlyCopyable {
    readonly read: Id<Type> | null;
    readonly change: Id<Type> | null;

    constructor(read: Id<Type> | null, change: Id<Type> | null) {
        design();
    }
}

/** [lld] A function value with the origins of its captures, Compare[origin_of(names)](7, newobject(...)). */
export function functionObject(
    link: mut<Link>,
    type: TypeId,
    number: uint32,
    object: ExpressionId,
    origins: CapturedOrigins,
): ExpressionId {
    design();
}

export function plainFunction(link: mut<Link>, type: TypeId, number: uint32): ExpressionId {
    design();
}
