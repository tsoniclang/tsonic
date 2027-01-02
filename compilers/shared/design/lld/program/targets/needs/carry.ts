/** [lld]
 * Project an explicit clone through the same source occurrence as a call,
 * including composite subjects. Record a written operator in answer or a
 * generated structural implementation in cloneBody. A direct read has
 * neither. Preserve exclusions for sites with no selected execution.
 * Ask the target for each need and carry the requirements to the callers.
 * When a definition gains a requirement or a field-only operation becomes actual,
 * revisit its callers. Do not change a supplier index or omit a conditional requirement.
 * Preserve the distinction through substitution and member projections. A composed
 * actual operation needs the matching operations of its fields. An unrelated type
 * use, including a loan of the same composite, never activates those operations.
 * At the declaration, a native or additional operation on a composed subject is constructed
 * like an argument whenever the language supplies all outer work. Calls keep
 * their own argument lists, as do native type applications. A request for the entire subject stays direct.
 * Keep this decision at the site, including for a native loan whose outer work requires no parts.
 * The first answer to a supply question is reused during propagation and publication.
 * Growth is a distinct question, since only proper parts may be requested then.
 * Ask once for the outer supply of a native Shape without a declaration. Carry any requested
 * parts in first occurrence order. Leave the supplied list empty if the shape asks for nothing.
 * A Shape that writes an interface, class, named record or union is a use of its declaration. Carry the requirements
 * placed on that declaration through its arguments, including nested uses, even for a native Shape.
 * A contract in a head is written at its placement. A constructed argument writes the
 * contract in the caller. For a generic class implementation, the definition itself writes
 * the checked receiver and contract in the class binders. Visit the nested type uses in
 * each of these scopes, including uses reached only by substitution. Register a scope
 * and term once and revisit its reader on changes to the declarations on which it depends.
 * Use the whole view of a reached test after substitution, including a compound view
 * such as T | null. Read the partition proved by that selected use, without recomputing
 * a test from the body's narrowed value or from the target language.
 * A type test needs both its subject and its pattern. Carry a varying pattern to the
 * caller even when the subject is fixed. Publish an answer only for the substituted pair.
 * A closed contract or alias can be named without any storage demand. Supply
 * it through its checked actuals, just as for a closed stored class.
 * Keep method requirements on their own calls. A runtime carrier without a declaration has no such edge.
 * Visit the calls that a selected application reaches. At each call put the arguments in the place of the
 * parameters of the requirement:
 *   a closed argument: the supplier is recorded and nothing goes on. This includes
 *   a composed term for which verification gives a closed image. Index the images by
 *   complete substitution before solving, using paired fields, slots, expressions,
 *   results and direct call arguments. An explicit type argument need never occur
 *   in a value. Match it to its own callee argument, including external calls.
 *   These pairs supply applications and never decide the form of a declaration.
 *   an open term that the caller writes, or a remapped one: ask supply.
 * A remapped subject whose parameters come back to the same places is the same subject. So
 * swap<A, B> that calls swap<B, A> has two requirements and ends. A subject grows only if one argument
 * term of one call stands inside itself after equal subjects have come together, as N - 1 in N - 1.
 * Then ask supply with `grows`, and the parts of the answer may name only terms that the caller writes.
 * This stops the chain. It is no evidence that a parameter fails.
 * Form the suppliers of every call that the written body keeps, also of one that no application reaches,
 * from the terms of the caller. Such a call gives no application and no demand.
 * Ask each pair of need and range once, and each pair of need and subject once. An answer that depends
 * on anything else is a fault of the target.
 * A later requirement can only add to a finite head or strengthen a previous entry.
 */
import type { Uses } from "./uses.js";
import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { borrow, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { BodyId, InstanceId } from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Answer, Need, NeedId, Requirement, RequirementId } from "./need.js";
import type { Site, Subject } from "./need.js";
import type { Groups } from "./groups.js";
import type { Range, DeclaredAnswer, Provider } from "./range.js";
import type { Evaluations, EvaluationUse } from "./evaluations.js";
import type { Needs } from "./sites.js";
import type { Language, Terms, Supplied, Supplier, TestAnswer, Unreachable } from "./answers.js";

/** [lld] Declare direct needs first. Each use reads the ordered requirements of
 * the declarations that it mentions and subscribes to later insertions. A composed
 * term can add a dependency on a hook, a method or a type below the outer term.
 * Build the final ordered suppliers only after the queue empties. Do not depend
 * on the order in which a requirement propagated through callers. */
export class Requirements {
    readonly evaluations: Evaluations;
    constructor(
        program: Program,
        selected: Selection,
        needs: Needs,
        links: owned<ExternalForms | null>,
        language: Language,
    ) {
        design();
    }
    /** [lld] Declared need or a copy or end introduced by a supplier part.
     * Preserve the identity of each source need. */
    /** [lld] The needs and occurrence map shared by publication and coverage. */
    /** [lld] A direct call in a written body names the selected definition by declaration.
     * A declaration with no output body has no group. This lookup never creates an application. */
    functionBody(source: DeclarationId): InstanceId | null {
        design();
    }
    /** [lld] Count the distinct open evaluation tuples at this definition after the same work queue
     * has settled for the individual needs. Preserve first discovery order. */
    evaluationCount(own: DeclarationId): uint32 {
        design();
    }
    /** [lld] Read one tuple in the receiving binders. Its site indexes evaluations. */
    evaluationAt(own: DeclarationId, index: uint32): borrow<EvaluationUse, this> {
        design();
    }
    /** [lld] All requirement identities are dense from zero up to this count. */
    count(): uint32 {
        design();
    }
    declared(): borrow<Needs, this> {
        design();
    }
    need(id: NeedId): borrow<Need, this> {
        design();
    }
    at(id: RequirementId): borrow<Requirement, this> {
        design();
    }
    /** [lld] Loan propagation across matching binding paths and selected witnesses. */
    loans(): borrow<PairIndex, this> {
        design();
    }
    groups(): borrow<Groups, this> {
        design();
    }
    terms(): borrow<Terms, this> {
        design();
    }
    /** [lld] A checked exclusion names the excluded site. Otherwise return the
     * checked constant or, for a tag test, the positive alternatives in order.
     * A missing site without exclusion is an error. */
    test(application: BodyId, need: NeedId, site: Site): TestAnswer | Unreachable {
        design();
    }
    /** [lld] Direct requirement, absent for an operation constructed from its parts or a decomposed shape. */
    direct(need: NeedId): RequirementId | null {
        design();
    }
    /** [lld] Validate the excluded source site against its concrete subject and substituted contract. */
    exclusion(supplier: Unreachable): boolean {
        design();
    }
    supplied(): borrow<List<Supplied>, this> {
        design();
    }
    /** [lld] All declared proofs for a need, including unused alternatives.
     * Only supplied() owns executable instance and exclusion evidence. */
    answers(need: NeedId): borrow<List<DeclaredAnswer>, this> {
        design();
    }
    /** [lld] All declared providers of a static member, including library and unused
     * clauses. Each has the applied interface in its own receiver's variables. */
    providers(contract: DeclarationId, position: uint32): List<Provider> {
        design();
    }
    range(need: NeedId): borrow<Range, this> {
        design();
    }
    answer(need: NeedId): Answer {
        design();
    }
    /** [lld] In the order of the head: first those of the class, then the own ones, each in the order of their needs. */
    of(own: DeclarationId): IdList<Requirement> {
        design();
    }
    /** [lld] The suppliers written between the type arguments, in declaration
     * order. A closed type has no enclosing binder. Reuse the same row at every
     * occurrence of the term with the same enclosing binders. */
    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        design();
    }
    /** [lld] A selected function may be used by dispatch, an exported entry or a function value.
     * Substitute its actuals and receiver once. Read the settled method head in order, without
     * class arguments. Construct missing composite terms, preserving checked exclusions.
     * A function with an empty head has an empty list. Reject an unselected application. */
    instance(id: InstanceId): borrow<List<Supplier>, this> {
        design();
    }
    /** [lld] One supplier per requirement of the used declaration, in order. A body holds a call or
     * a use of a type. A written type holds a field. A need absent at this site is an internal error.
     * An empty list means the use exists and the declaration has no requirements.
     */
    supply(written: BodyId, need: NeedId, site: Site): borrow<List<Supplier>, this> {
        design();
    }
    /** [lld] Read the coverage row for this need at this site. Application is the enclosing
     * instance, also for an arrow. Null as input asks for the strictest check of the declared
     * domain, even without a caller. Null as output requires a recorded omission by a number
     * or choice of this application. Reject a foreign member, absent need or missing coverage.
     */
    /** [lld] Selected operations read through their declaration and original phase. */
    events(): borrow<Uses, this> {
        design();
    }
    check(written: BodyId, need: NeedId, site: Site, application: InstanceId | null): SiteCheck | null {
        design();
    }
}
