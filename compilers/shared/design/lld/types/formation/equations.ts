/** [lld]
 * Owns: ordered equations of a conditional alias. Reserve the declaration before
 * binding recursive applications. Each row has its own capture binders and scope.
 * Register the false spine in order, with one final fallback. Lift a nested choice
 * with its free variables in lexical order. Type both branches under their own
 * evidence. Hold applications without expanding either result until demanded.
 * Excludes: proving the test, selecting a supplier or executing a static request
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { TypeId, TypeRange } from "../rows/type-rows.js";

export class Equation implements ImplicitlyCopyable {
    readonly subject: TypeId;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly result: TypeId;
    readonly site: NodeId;

    constructor(subject: TypeId, predicate: TypeId, captures: TypeRange, result: TypeId, site: NodeId) {
        design();
    }
}

export class Equations {
    constructor() {
        design();
    }

    append(this: mut<Equations>, head: DeclarationId, row: Equation): void {
        design();
    }

    finish(this: mut<Equations>, head: DeclarationId, fallback: TypeId): void {
        design();
    }

    at(head: DeclarationId, position: uint32): Equation | null {
        design();
    }

    fallback(head: DeclarationId): TypeId {
        design();
    }
}
