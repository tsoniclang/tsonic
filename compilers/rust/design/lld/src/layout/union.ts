/** [lld]
 * Use the parameter list and image substitution of the selected record or union. Preserve the source order even for repeated actuals.
 * Owns: Rust optional forms and the chosen names of each enum, loan and case.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import type { borrow, owned, mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Test by declared slot identity, including the arms of a written union and repeated arguments. */
export function includesSlot(program: Program, type: TypeId, slot: TypeId): boolean {
    design();
}

/** [lld] A loan of the slot, an optional loan and fields containing those loans do not require a sized owner.
 * A container of the slot or a callable mentioning it retains its own representation requirements. */
export function storesSlot(program: Program, type: TypeId, read: boolean, slot: TypeId): boolean {
    design();
}

export function absence(program: Program, type: TypeId): boolean {
    design();
}

export function tagged(program: Program, type: TypeId): boolean {
    design();
}

export function nullable(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] One entry per selected non-null union and its loan. A case belongs to that pair. */
export class UnionNames {
    constructor() {
        design();
    }

    define(this: mut<UnionNames>, root: TypeId, name: owned<string>, loan: owned<string>): void {
        design();
    }

    add(this: mut<UnionNames>, root: TypeId, arm: TypeId, name: owned<string>): void {
        design();
    }

    /** [lld] Index both enum names by the same words as the selected representative. Reject duplicate or missing entries. */
    alias(this: mut<UnionNames>, root: TypeId, representative: TypeId): void {
        design();
    }
    /** [lld] Index an alternative by the position of the corresponding representative payload. */
    aliasArm(this: mut<UnionNames>, root: TypeId, arm: TypeId, representative: TypeId, member: TypeId): void {
        design();
    }

    name(program: Program, union: TypeId, loan: boolean): borrow<string, this> {
        design();
    }

    path(program: Program, union: TypeId, loan: boolean): string {
        design();
    }

    variant(program: Program, union: TypeId, arm: TypeId): borrow<string, this> {
        design();
    }
}

/** [lld] Identify a shared record whose declaration has only read fields. Its parameters denote physical reads in field order, including repeated or compound source types. */
export function readRecord(program: Program, source: Definitions, type: TypeId): boolean {
    design();
}

/** [lld] Count type arguments by their selected family, including the single payload of an option. A non-application or a fixed enum without a selected family contributes no positions. */
export function arity(program: Program, source: Definitions, type: TypeId): uint32 {
    design();
}

/** [lld] Read the same parameter in the open or closed image, using shared union correspondence. */
export function argument(program: Program, source: Definitions, type: TypeId, image: TypeId, index: uint32): TypeId {
    design();
}
