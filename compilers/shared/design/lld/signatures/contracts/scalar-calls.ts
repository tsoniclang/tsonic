/** [lld]
 * Data and work: The proved winner for each choice of a finite parameter, by call and open signature (coverage)
 * Excludes: Finding the winner
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";

export class ScalarWinner implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly members: TypeRange;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(
        members: TypeRange,
        declaration: DeclarationId,
        owner: TypeId | null,
        actuals: TypeRange,
        signature: TypeId,
    ) {
        design();
    }
}

export class Coverage {
    readonly parameters: TypeRange;

    constructor(parameters: TypeRange) {
        design();
    }

    record(this: mut<Coverage>, winner: ScalarWinner): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(index: uint32): ScalarWinner {
        design();
    }

    winner(domain: uint32): ScalarWinner {
        design();
    }
}

export class ScalarCalls {
    constructor() {
        design();
    }

    publish(this: mut<ScalarCalls>, site: NodeId, signature: TypeId, proof: owned<Coverage>): void {
        design();
    }

    /** [lld] Enumerate lexical proofs, including alternatives with no selected caller. */
    count(): uint32 {
        design();
    }
    site(position: uint32): uint32 {
        design();
    }
    signature(position: uint32): uint32 {
        design();
    }
    proof(position: uint32): borrow<Coverage, this> {
        design();
    }

    parameters(site: NodeId, signature: TypeId): TypeRange | null {
        design();
    }

    selected(site: NodeId, signature: TypeId, domain: uint32): ScalarWinner {
        design();
    }
}
