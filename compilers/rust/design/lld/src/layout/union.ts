import type { SelectedBody } from "@program/targets/control/bodies";
import type { RequirementKey } from "@core/storage/key";
import type { IdList } from "@base/identity/list";
import type { Groups } from "@program/targets/needs/groups";
import type { Parameter } from "@program/targets/needs/need";
/** [lld]
 * Look up the formal by declaration and position. The published contract's
 * own type can be an application and cannot identify a declared variable.
 * A static contract argument used only as the complete type of read inputs
 * permits an unsized referent. Inspect all members of the declared contract.
 * The argument index belongs to the contract, even through a permuted call.
 * Use the parameter list and image substitution of the selected record or union. Preserve the source order even for repeated actuals.
 * Owns: Rust optional forms and the chosen names of each enum, loan and case.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import type { borrow, owned, mut, uint32 } from "@platform/core";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

/** [lld] Test by declared slot identity, including the arms of a written union and repeated arguments. */
export function includesSlot(program: Program, type: TypeId, slot: TypeId): boolean {
    design();
}

/** [lld] A loan of the slot, an optional loan and fields containing those loans do not require a sized owner.
 * A container of the slot or a callable mentioning it retains its own representation requirements. */
export function storageRole(program: Program, body: SelectedBody, type: TypeId): boolean {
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

/** [lld] A callback input contributes only its referent when it passes the bare parameter
 * by shared reference and the parameter occurs nowhere else in the signature. Require
 * that role of every occurrence in a record before using the read type for its parameter. */
export function contractRead(program: Program, type: TypeId, position: uint32): boolean {
    design();
}

/** [lld] Return the contract argument position of a read-only member input. */
export function memberRead(program: Program, key: RequirementKey, input: uint32): uint32 | null {
    design();
}

/** [lld] Identify a read slot of a stored callback. */
export function callbackRead(program: Program, type: TypeId, slot: TypeId): boolean {
    design();
}

/** [lld] Record each read on its source declaration and position. A sized scalar is direct.
 * A declared instance method requires the nominal receiver. It cannot be a text
 * slice. When storage already requires the nominal type, reuse it for
 * reads of that receiver. A read alone can still accept an unsized type.
 * A read without storage uses the original, possibly unsized, binder. Otherwise use a coherent
 * projection on a closed scalar range. Only an open mixed range takes the registered parameter.
 * Repeated uses agree. Never derive the form from the concrete arguments at a call. */
export class ReadHeads {
    constructor(mixed: Parameter) {
        design();
    }
    record(
        this: mut<ReadHeads>,
        program: Program,
        head: uint32,
        position: uint32,
        term: TypeId,
        stored: boolean,
    ): void {
        design();
    }
    unsized(head: uint32, position: uint32): boolean {
        design();
    }
    projects(head: uint32, position: uint32): boolean {
        design();
    }
    extra(head: uint32, position: uint32): Parameter | null {
        design();
    }
}

/** [lld] Substitute each record's pattern into the declared field. A parameter used only as a
 * callback referent can be unsized. Test the other fields for a storage role. Group by the
 * declaration even when two positions have the same closed argument. */
export function classReads(
    program: Program,
    source: Definitions,
    types: IdList<TypeRow>,
    groups: Groups,
    mixed: Parameter,
): ReadHeads {
    design();
}
