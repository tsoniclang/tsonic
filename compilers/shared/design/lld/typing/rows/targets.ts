/** [lld]
 * Owns: Selected declaration with its applied header and optional bound, or a requirement with its signature
 * For an open operator use record the proving requirement, ordered operand types and result.
 * The ordinary read inputs and result contract determine the use of each source place.
 * Keep the same choice on forwarding. Do not retain an overload set in a typed body.
 * Excludes: Instance numbers
 * Use Requirement for a method, a named static member or a computed slot. Keep the selected
 * declaration, actuals and substituted callable signature. The absence of a value receiver is part of
 * the signature.
 */

import { design } from "../../design.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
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

export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;
    readonly bound: TypeId | NodeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange,
        header: CallableHeader,
        bound: TypeId | NodeId | null,
    ) {
        design();
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    design();
}
