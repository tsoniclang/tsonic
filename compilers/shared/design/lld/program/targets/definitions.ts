/** [lld]
 * Own the written representative of every selected host instance and nominal or union layout.
 * Retain the verified rows and ids. Record open type positions before substitution.
 * Start together only within a single template or nominal declaration. Compare ordered
 * fields, signatures, storage, operations, uses and outcomes with the parameters restored.
 * Choose a single loan policy before solving. With joinLoans, combine
 * the two may requirements after solving, once per partition. Otherwise
 * preserve each selected requirement as part of equality with no additions
 * or propagation. Use the same policy for the initial groups and every
 * refinement. No writer may override individual facts. Only refinement
 * accepts opaque layout and routine keys. Inequality of two keys can split
 * a candidate and cannot join two. Require the current group at every referenced
 * layout and direct call. Split monotonically until no representative changes.
 * A static interface requirement instead depends on its retained open
 * signature and the selected call effects. Preserve its closed witness.
 * A fresh split in a recursive callee reaches its callers on the next pass.
 * Keep quotation arguments, generated copies and missing correspondence separate. The plan never changes selection.
 */
import { design } from "../../design.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Result, Storage } from "./control/bodies.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import type { InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { origins, owned } from "../../platform/core.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";

import { SharedUnion } from "./unions.js";
export type { Representatives };

class Representatives {
    constructor(types: owned<Uint32Vector>, bodies: owned<Uint32Vector>, raised: owned<PairIndex>) {
        design();
    }
    /** [lld]
     * A writer reads storage requirements here for every member, including
     * the representative. Return the selected requirement or any addition
     * proved by familyLoans for that loan. Never expose a member's weaker
     * bit. An owner or a synthetic nonloan has neither requirement.
     */
    storedLoan(place: Storage | Result): boolean {
        design();
    }
    interfaceLoan(place: Storage | Result): boolean {
        design();
    }
    routine(id: InstanceId): InstanceId {
        design();
    }
    layout(type: TypeId): TypeId {
        design();
    }
}

export class Definitions {
    readonly groups: Representatives;
    constructor(program: Program, selected: Selection, joinLoans: boolean) {
        design();
    }
    /** [lld] Read the original result and the types at corresponding selected occurrences. Check the local stamp. Generated homes inherit their slot types. Additional implicit homes have no binder. */
    result(id: InstanceId): TypeId | null {
        design();
    }
    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        design();
    }
    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        design();
    }
    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        design();
    }

    /** [lld] Read a retained static interface requirement, disjoint from direct applications. Validate the expression stamp for either lookup. */
    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        design();
    }

    /** [lld] The open union that supplies the family's binder positions. Each writer refines union identities by the same layout keys used for classes. */
    union(type: TypeId): TypeId | null {
        design();
    }
    /** [lld] Supply one source, alias and application together. Retire the separate source lookup when all writers read this value. */
    unionBindings(type: TypeId): origins<SharedUnion | null, this> {
        design();
    }
    /** [lld] Return the unique corresponding arm in the requested union in either direction. */
    arm(union: TypeId, member: TypeId): TypeId | null {
        design();
    }

    /** [lld]
     * Classify the release paths a writer must actually express at a type
     * parameter. Both vectors have one position per type. Input zero means
     * native or absent. Equal positive inputs admit the same native operation
     * and bound. A nonzero output distinguishes different planned paths.
     * Use these keys only to refine otherwise compatible definitions.
     */
    releasePaths(planned: Uint32Vector): Uint32Vector {
        design();
    }

    /** [lld] Return a separate refinement of the program groups. Neither the groups nor the keys are changed. */
    refine(layoutKeys: Uint32Vector, routineKeys: Uint32Vector): Representatives {
        design();
    }
}
