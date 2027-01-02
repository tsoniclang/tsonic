/** [lld]
 * Ask the target for each need, carry the requirements to the callers and divide the applications. One
 * worklist does all three, because each can begin the others again:
 *   a definition gets a requirement: visit its callers;
 * A Shape that writes a class, named record or union is a use of its declaration. Carry the requirements
 * placed on that declaration through its arguments, including nested uses, even for a native Shape.
 * Keep method requirements on their own calls. A runtime carrier without a declaration has no such edge.
 * Visit the calls that a selected application reaches. At each call put the arguments in the place of the
 * parameters of the requirement:
 *   a closed argument: the supplier is recorded and nothing goes on;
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
 * Requirements only increase, groups only divide, and both are finite, so this ends.
 */
import type { Uses } from "./uses.js";
import type { Arguments } from "./substitution.js";
import { design } from "../../../design.js";
import type { PairIndex } from "../../../base/identity/pair-index.js";
import type { Id } from "../../../base/identity/id.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Answer, Copy, End, Need, NeedId, Remapped, Requirement, RequirementId } from "./need.js";
import type { Rules, Site, Subject } from "./need.js";
import type { Groups } from "./groups.js";
import type { Range } from "./range.js";
import type { Needs } from "./sites.js";

/** [lld]
 * One thing that the caller has to have: a fact about a term of the caller, on the definition or on its class.
 * An existing fact is named by id. A null position requests the entire term except during growth.
 * Otherwise index arguments in declaration order. A list, task, sequence or optional has its element
 * first. A number indexes distinct free parameters in first occurrence order. Interpret onClass as a
 * preference conditional on every free parameter belonging to the class. Shared alone substitutes terms.
 */
export class Part implements ImplicitlyCopyable {
    readonly fact: NeedId | End | Copy;
    readonly at: uint32 | null;
    readonly onClass: boolean;
    constructor(fact: NeedId | End | Copy, at: uint32 | null, onClass: boolean) {
        design();
    }
}

/** [lld]
 * The form that supplies a requirement, and what it takes. `form` belongs to the target and shared
 * only keeps it: the end of V[] by the walk over a list, with the end of V as its one part.
 * No part: the term supplies the requirement by itself.
 */
export class Supply {
    readonly form: uint32;
    readonly parts: List<Part>;
    constructor(form: uint32, parts: owned<List<Part>>) {
        design();
    }
}

/** [lld] The questions to a target. Each has to give the same answer to the same question. */
export interface Language {
    rules(): borrow<Rules, this>;
    answer(need: Need, range: Range): Answer;
    /** [lld] Placement preference for direct requirements and bare forwarded parameters. */
    onClass(need: Need): boolean;
    /** [lld] Ask only for a composed open subject. A bare parameter passes the need directly.
     * Shared prepends the requirements of the implementing method or declared hook, with the
     * receiver and method arguments substituted. Keep the first occurrence of each equal part.
     * The language refers to this need by id and adds only the parts of its outer operation. */
    supply(id: NeedId, need: Need, subject: TypeId, grows: boolean): Supply;
}

/** [lld] The remapped terms that exist. */
export class Terms {
    constructor() {
        design();
    }
    /** [lld] Intern a normalized term that does not occur directly in the caller. Only the solver owns the
     * mutable table. Preserve argument order, repetitions and the distinction between a source id and a
     * previously remapped term at the same position. Targets receive only the immutable view.
     */
    intern(this: mut<Terms>, term: TypeId, arguments_: owned<List<Subject>>): Id<Remapped> {
        design();
    }
    /** [lld] Compose the existing map with the caller's map. Restore the original
     * term for identity, including after a permutation and its inverse. */
    substitute(this: mut<Terms>, program: Program, subject: Subject, bindings: Arguments): Subject {
        design();
    }
    /** [lld] Seal every published term under taking its nested parts. */
    prepare(this: mut<Terms>, program: Program): void {
        design();
    }
    /** [lld] Substitute a written part in the sealed table. A missing composition is an error. */
    find(program: Program, term: TypeId, map: Id<Remapped>): Subject {
        design();
    }
    /** [lld] The simultaneous substitution carried by a subject. */
    mapping(program: Program, subject: Subject): Arguments {
        design();
    }
    term(subject: Subject): TypeId {
        design();
    }
    part(this: mut<Terms>, program: Program, subject: Subject, at: uint32): Subject {
        design();
    }
    at(id: Id<Remapped>): borrow<Remapped, this> {
        design();
    }
}

/** [lld] The requirement of the caller, a closed term, or a form of the target with its parts in the caller. */
export class FromCaller implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        design();
    }
}
export class FromTerm implements ImplicitlyCopyable {
    readonly contract: Subject | null;
    readonly term: TypeId;
    constructor(term: TypeId, contract: Subject | null) {
        design();
    }
}
export class Built {
    readonly contract: Subject | null;
    readonly subject: Subject;
    readonly form: uint32;
    readonly parts: List<Supplier>;
    constructor(subject: Subject, contract: Subject | null, form: uint32, parts: owned<List<Supplier>>) {
        design();
    }
}
/** [lld] What the written call passes. It is the same for every application of the body, so it always exists, also where some application does not reach the call. */
/** [lld] A concrete answer is keyed by term, need and substituted contract. */
export class Supplied implements ImplicitlyCopyable {
    readonly contract: Subject | null;
    readonly term: TypeId;
    readonly need: NeedId;
    readonly form: uint32 | null;
    readonly excluded: Site | null;
    readonly answer: InstanceId | ExternalId | null;
    constructor(
        term: TypeId,
        need: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        excluded: Site | null,
        answer: InstanceId | ExternalId | null,
    ) {
        design();
    }
}

export class Unreachable implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly site: Site;
    readonly subject: Subject;
    readonly contract: Subject | null;
    constructor(need: NeedId, site: Site, subject: Subject, contract: Subject | null) {
        design();
    }
}

export class TestAnswer {
    readonly constant: boolean | null;
    readonly yes: IdList<TypeRow>;
    constructor(constant: boolean | null, yes: owned<IdList<TypeRow>>) {
        design();
    }
}

export type Supplier = FromCaller | FromTerm | Built | Unreachable;

/** [lld] Declare direct needs first. Each use reads the ordered requirements of
 * the declarations that it mentions and subscribes to later insertions. A composed
 * term can add a dependency on a hook, a method or a type below the outer term.
 * Build the final ordered suppliers only after the queue empties. Do not depend
 * on the order in which a requirement propagated through callers. */
export class Requirements {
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
    /** [lld] Direct requirement of a definition, absent for a decomposed shape. */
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
    /** [lld] One supplier per requirement of the used declaration, in order. A body holds a call or
     * a use of a type. A written type holds a field. A need absent at this site is an internal error.
     * An empty list means the use exists and the declaration has no requirements.
     */
    /** [lld] The suppliers written between the type arguments, in declaration
     * order. A closed type has no enclosing binder. Reuse the same row at every
     * occurrence of the term with the same enclosing binders. */
    type(own: DeclarationId | null, term: Subject): borrow<List<Supplier>, this> {
        design();
    }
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
