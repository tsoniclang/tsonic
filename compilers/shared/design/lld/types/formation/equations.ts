/** [lld]
 * Owns: ordered equations of a conditional alias. Reserve the declaration before
 * binding recursive applications. Each row has its own capture binders and scope.
 * Register the false spine in order, with one final fallback. Lift a nested choice
 * with its free variables in lexical order. Type both branches under their own
 * evidence. Hold applications without expanding either result until demanded.
 * The reserved head, not the enclosing declaration, keys the rows. Ordinary
 * and partially applied constructors instantiate their template first. Only
 * an application of the reserved head consults these equations.
 * Excludes: proving the test, selecting a supplier or executing a static request
 */

import { design } from "../../design.js";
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

    // [lld] Enumerate the reserved heads with equations once in declaration checks.
    count(): uint32 {
        design();
    }

    head(index: uint32): TypeId {
        design();
    }

    append(this: mut<Equations>, head: TypeId, row: Equation): void {
        design();
    }

    finish(this: mut<Equations>, head: TypeId, fallback: TypeId): void {
        design();
    }

    at(head: TypeId, position: uint32): Equation | null {
        design();
    }

    fallback(head: TypeId): TypeId {
        design();
    }
}
