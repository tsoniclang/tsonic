/** [lld]
 * Own the written representative of every selected host instance and nominal or union layout.
 * Retain the verified rows and ids. Record open type positions before substitution.
 * Start together only within a single template or nominal declaration. Compare ordered
 * fields and their storage with the parameters restored. Compare signatures, operations,
 * uses and outcomes at the routine that requires them. Propagate a field storage split to
 * its container and a callee split to its callers. Do not propagate a method split back
 * to its receiver. Keep the selected operations for every closed application.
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
import type { RequirementFailures } from "./family-loans.js";
import type { Result, Storage, SelectedBody } from "./control/bodies.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { List } from "../../platform/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BindingRef, ExpressionRef } from "../../core/bodies/structure.js";
import type { InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { borrow, origins, owned } from "../../platform/core.js";
import type { Program, StaticContract } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

import type { SharedShape } from "./families.js";
export type { Representatives };

class Representatives {
    constructor(
        types: owned<Uint32Vector>,
        bodies: owned<Uint32Vector>,
        raised: owned<PairIndex>,
        failures: owned<RequirementFailures>,
    ) {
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
    /** [lld]
     * The open member can fail if any selected direct witness can fail.
     * Use this only for the written requirement and its implementations.
     * Keep the selected effect at each closed call.
     */
    requirementFails(key: RequirementKey): boolean {
        design();
    }
    /** [lld]
     * A retained requirement invocation can fail in the written routine
     * if any member of its family can fail at this occurrence. Preserve
     * the selected failure path where present. If the selected call is
     * total but this read is true, entry correspondence proved direct
     * propagation with no local action or handler. Always recompute
     * from the members remaining after each refinement.
     */
    requirementCallFails(body: SelectedBody, ref: ExpressionRef): boolean {
        design();
    }
    routine(id: InstanceId): InstanceId {
        design();
    }
    layout(type: TypeId): TypeId {
        design();
    }
}

/** [lld]
 * One written binder. Retain direct checked claims in evidence order,
 * applied to variables in the declaring scope. An unsupported condition
 * is not evidence for a bound. Mark the list incomplete in that case.
 * Never derive a bound from calls, a particular witness or a name.
 */
export class Formal {
    readonly type: TypeId;
    readonly name: string | null;
    readonly contracts: IdList<TypeRow>;
    readonly complete: boolean;

    constructor(program: Program, type: TypeId) {
        design();
    }
}

import type { End } from "./control/cleanup.js";

/** [lld] Requirements of a selected application. Match each site to its original position by binding, expression, call or requirement. A comparison names the operation, whose two uses identify its operands. Keep repeated sites. A hash call has the ordinary selected call witness. */
export class OperationSites {
    readonly ends: List<End>;
    readonly copies: List<ExpressionRef>;
    readonly comparisons: List<ExpressionRef>;
    readonly calls: List<ExpressionRef>;

    constructor(body: SelectedBody) {
        design();
    }
}

export class Definitions {
    readonly groups: Representatives;
    constructor(program: Program, selected: Selection, joinLoans: boolean) {
        design();
    }
    /** [lld]
     * Return only the subject's own parameters in declaration order.
     * Resolve a selected method by its recorded source identity. A nominal
     * type, an interface self or an open member identifies its own owner. Never
     * conflate class, method and interface parameters with equal spellings.
     */
    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        design();
    }

    /** [lld] Return the open declaration for an interface application or its self type. No runtime delivery is necessary. Other types have no contract here. */
    contract(type: TypeId): borrow<StaticContract | null, this> {
        design();
    }

    /** [lld] Read the reachable expression sites and unfiltered end operations of one selected host application. Derive no new access, dispatch or cleanup decision. */
    operations(id: InstanceId): OperationSites {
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

    /** [lld] Supply the open source, declaration pattern, binders and application together. Each writer refines union identities by the same layout keys used for classes. Null without a witnessed open form, and for a type that is no union. */
    union(type: TypeId): origins<SharedShape | null, this> {
        design();
    }

    /** [lld] The open record that this record comes from, such as Row<K, V>. Null without a witnessed open form, and for a type that is no record. */
    record(type: TypeId): origins<SharedShape | null, this> {
        design();
    }

    /** [lld] The common payload name for a union, including a closed union with no open source. */
    unionName(type: TypeId): string {
        design();
    }

    /** [lld] Return the unique corresponding arm in the requested union in either direction. */
    arm(union: TypeId, member: TypeId): TypeId | null {
        design();
    }

    /** [lld]
     * Return a separate refinement of the program groups. Neither the groups nor the keys are changed.
     * The member with the lowest rank represents its group, then the lowest position. A target ranks a
     * member by the native bounds that its arguments need, so the representative has the weakest bounds.
     */
    refine(
        layoutKeys: Uint32Vector,
        routineKeys: Uint32Vector,
        layoutRanks: Uint32Vector,
        routineRanks: Uint32Vector,
    ): Representatives {
        design();
    }
}
