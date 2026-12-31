/** [lld]
 * Owns: Selected declaration with its applied header and optional bound, or a requirement with its signature
 * For an open operator use record the proving requirement, ordered operand types and result.
 * The ordinary read inputs and result contract determine the use of each source place.
 * Keep the same choice on forwarding. Do not retain an overload set in a typed body.
 * Excludes: Instance numbers
 * Use Requirement for a method, a named static member or a computed slot. Keep the selected
 * declaration, actuals and substituted callable signature. The absence of a value receiver is part of
 * the signature.
 * The optional inferred application identifies a contiguous range of direct input positions in the typed body. Count a value receiver once. The range is absent for ordinary calls.
 */

import { design } from "../../design.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type CallableHeader } from "../../signatures/types/publication.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";

export class Requirement implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly member: DeclarationId;
    readonly signature: TypeId;

    constructor(head: TypeId, member: DeclarationId, signature: TypeId) {
        design();
    }
}

export class DirectInput implements ImplicitlyCopyable {
    readonly binder: uint32;
    readonly position: uint32;
    constructor(binder: uint32, position: uint32) {
        design();
    }
}

export class InferredApplication implements ImplicitlyCopyable {
    readonly actuals: TypeRange;
    readonly first: uint32;
    readonly count: uint32;
    constructor(actuals: TypeRange, first: uint32, count: uint32) {
        design();
    }
}

export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;
    readonly observed: InferredApplication | null;
    readonly bound: TypeId | NodeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange | InferredApplication,
        header: CallableHeader,
        bound: TypeId | NodeId | null,
    ) {
        design();
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    design();
}
