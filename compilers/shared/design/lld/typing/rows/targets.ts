/** [lld]
 * Owns: Selected declaration with its applied header and optional bound, or a requirement with its signature
 * Excludes: Instance numbers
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
    readonly head: NodeId;
    readonly member: DeclarationId;
    readonly signature: TypeId;

    constructor(head: NodeId, member: DeclarationId, signature: TypeId) {
        design();
    }
}

export class Selected implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly header: CallableHeader;
    readonly bound: NodeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange,
        header: CallableHeader,
        bound: NodeId | null,
    ) {
        design();
    }
}

export function declaredOwner(bindings: Bindings, headers: Headers, declaration: DeclarationId): TypeId | null {
    design();
}
