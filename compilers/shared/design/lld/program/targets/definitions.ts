/** [lld]
 * Own the written representative and the reason for each additional group. Use the nominal declaration
 * and the checked method template, with the original field and method parameter identities, once.
 * Program.classLayout(type).fields gives the ordered Field rows. A nominal Field.declared is its open
 * type and Field.type its closed type. The method's application.owner names the owner. formals(owner)
 * and formals(id) are separate ordered lists. Use argument for either binder, never a closed-type search.
 * Each selected application keeps its own proof. Read differences from open sites at their decisions.
 * A static requirement takes the varying operation at its site, including a no-op end if the type has none.
 * Close dependencies to a fixed point. Only a difference that cannot be forwarded statically propagates.
 * Join the two may requirements after solving, once per partition. No writer may
 * override the selected facts. Only refinement
 * accepts layout and routine keys. Only records and unions accept nonzero layout keys.
 * Reject a layout key on a class. Its stored loan positions follow declaration order and have
 * the same count for every application, including a loan held through a type parameter.
 * A routine key can split a candidate and cannot join two. A direct call whose owner or
 * type arguments determine the callee can select its body statically. Keep the alternatives
 * at the call. Propagate a dependency when types alone cannot distinguish its choices.
 * Split monotonically until no representative changes.
 * A static interface requirement instead depends on its retained open
 * signature and the selected call effects. Preserve its closed witness.
 * A native key names a documented target limit. Count the first distinguishing site of each additional
 * written group once. Never change a selected application or use a second field table.
 * Restrict binders to parameters published with the declaration. A type constructor's
 * private hole variables do not extend its arity. A change of representative rebinds
 * the reason's occurrence and phase to the chosen body.
 * A writer may prove one external link at multiple applications. Require the same declaration, open signature, overload, origins, receiver and modes. A different failure, suspension or execution contract cannot share that operation. Keep each closed application for verification.
 * Keep each non-empty supplier set, its input position and all executor needs in the choice.
 * An empty or unknown set contributes no decision to the group.
 * Before using an attested native operation compare its selected executor demand with that of the
 * representative. Use the same answer at a call decision and when writing the native bridge.
 * Partition every attested operation by selected executor demand. Use one representative
 * within each partition, including the applications whose demand differs from the first.
 * Refine each routine by its selected type keys under reason 2. Pass only this
 * distinction through ordinary open calls, independently of the other reasons for separating
 * the callee. Revisit callers until both the key classes and the representatives are stable.
 * For a key distinction the position of UnrepresentableParameter is the first contributing
 * expression. For a static argument it is the argument position.
 */
import { design } from "../../design.js";
import type { Result, Storage, SelectedBody } from "./control/bodies.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { List } from "../../platform/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { BindingRef, ExpressionRef, Point } from "../../core/bodies/structure.js";
import type { ExternalId, InstanceId, InstanceKey, RequirementKey } from "../../core/storage/key.js";
import type { borrow, origins, owned, ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { Program, StaticContract } from "../rows/program.js";
import type { Written } from "./publication/written.js";
import type { Selection } from "./publication/select.js";

import type { SharedShape } from "./families.js";
/** [lld] A declaration or body application. The same argument can fill two distinct binders. */
export type Subject = InstanceId | TypeId;

export class EndRequirement implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    constructor(needed: boolean, fails: boolean) {
        design();
    }
}

/** [lld] Point in the written body of this additional method group. */
export class BranchChoice implements ImplicitlyCopyable {
    readonly point: Point;
    constructor(point: Point) {
        design();
    }
}

/** [lld] A method only. A parameter cannot by itself split a class. */
export class UnrepresentableParameter implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }
}

export class DomainChoice implements ImplicitlyCopyable {}

/** [lld] These positions select the departure and work in the written body of this method group. */
export class ExitChoice implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly ordinal: uint32;
    constructor(entry: uint32, ordinal: uint32) {
        design();
    }
}

/** [lld] A target supplies the key at refine. Its named limit and example belong to the target design. */
export class TargetLimit implements ImplicitlyCopyable {
    readonly key: uint32;
    constructor(key: uint32) {
        design();
    }
}

export type Split = BranchChoice | UnrepresentableParameter | DomainChoice | ExitChoice | TargetLimit;

/** [lld] Record the target proof for one application only after checking its shared operation contract against the proposed representative. */
export class ExternalForms {
    constructor(program: Program, proposed: PairIndex) {
        design();
    }
    representative(id: ExternalId): ExternalId | null {
        design();
    }
}

class DefinitionScope {
    readonly program: borrow<Program, program>;
    readonly selected: borrow<Selection, selected>;
    readonly sources: Uint32Vector;
    readonly links: PairIndex;
    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        design();
    }
}

/** [lld] Internal ordered partition with reasons indexed by final representative. */
class Partition {
    members: Uint32Vector;
    groups: Uint32Vector;
    reasons: List<Split | null>;
}

export type { Representatives };

class Representatives {
    private readonly forms: Written;
    constructor(scope: DefinitionScope, types: owned<Partition>, bodies: owned<Partition>) {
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
    /** [lld] Null for the first group of its declaration. Query a representative once when counting.
     * Members give the same answer as their representative, also after a target refinement. */
    reason(subject: Subject): Split | null {
        design();
    }
    /** [lld] The union of the selected end requirements on this binder in the final group.
     * This sets a static bound. Never infer which closed ends run or where they run from this answer. */
    end(subject: Subject, parameter: TypeId): EndRequirement {
        design();
    }
    /** [lld] The written routes with storage types of the representative.
     * Nonrepresentatives keep the original selected proof for their own checks. */
    implementation(selected: Selection, id: InstanceId): borrow<SelectedBody, this | selected> {
        design();
    }

    /** [lld]
     * The body to emit once for this group. All members name the same selected body under the
     * group's choices and joined static requirements. It supplies declared types, uses, homes,
     * calls, plans, exits and continuations. A required end occurs at every verified site, including
     * where one closed witness supplies a no-op. The closed proofs stay with Selection.
     * A generic singleton retains its declared parameters. Other singletons use the original selected body.
     */
    written(selected: Selection, id: InstanceId): borrow<SelectedBody, this | selected> {
        design();
    }
    /** [lld]
     * Validate the reference against the written body. Return every distinct closed callee
     * in order of first use by a member in program order when the site selects more than
     * one written direct callee. Return no choices for a single group or a requirement.
     */
    choices(id: InstanceId, ref: ExpressionRef): List<InstanceId> {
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
    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        design();
    }
    /** [lld]
     * Return only the subject's own parameters in declaration order.
     * Resolve a selected method by its recorded source identity. A nominal
     * type, an interface self or an open member identifies its own owner. Never
     * conflate class, method and interface parameters with equal spellings.
     */
    /** [lld] The attested link with matching selected executor demand, or null for a closed call. */
    external(id: ExternalId): ExternalId | null {
        design();
    }
    formals(subject: InstanceId | TypeId | DeclarationId): List<Formal> {
        design();
    }

    /** [lld] Resolve an owner or method binder by declaration and position. Null for an unrelated binder. */
    argument(subject: Subject, parameter: TypeId): TypeId | null {
        design();
    }
    /** [lld] For a parameter of this application return its closed language end and failure.
     * Reject an unrelated binder. Native storage destruction remains with the target. */
    end(subject: Subject, parameter: TypeId): EndRequirement {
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
    /** [lld] The declared type of the receiver, if present. Keep the original variables even when two arguments have the same closed type. */
    receiver(id: InstanceId): TypeId | null {
        design();
    }

    /** [lld] The open result of the signature, the counterpart of the closed signature of the selected body. */
    result(id: InstanceId): TypeId | null {
        design();
    }
    binding(id: InstanceId, ref: BindingRef): TypeId | null {
        design();
    }
    expression(id: InstanceId, ref: ExpressionRef): TypeId | null {
        design();
    }
    /** [lld] A direct local or native invocation retains the owner and actuals of its declaration before substitution. */
    call(id: InstanceId, ref: ExpressionRef): InstanceKey | null {
        design();
    }

    /** [lld] Read a retained static interface requirement, disjoint from direct applications. Validate the expression stamp for either lookup. */
    requirement(id: InstanceId, ref: ExpressionRef): RequirementKey | null {
        design();
    }

    /** [lld] Supply the open source, declaration pattern, binders and application together. Only structural types allow layout keys. Null without a witnessed open form, and for a type that is no union. */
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
     * Require zero layout keys outside records and unions. Reject a class key.
     * Return a separate refinement of the program groups. Neither the groups nor the keys are changed.
     * Prefer the member with every failure route, then a failing witness. Break ties by native rank and then program order. A target ranks a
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
