/** [lld] Target decisions, reusable term identities and the ordered supplier values returned to a writer. */
import type { Arguments } from "./substitution.js";
import { design } from "../../../design.js";
import type { Id } from "../../../base/identity/id.js";
import type { IdList } from "../../../base/identity/list.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { PrimitiveWitness } from "../../../types/domains/operators.js";
import type { Program } from "../../rows/program.js";
import type { Answer, Copy, End, Need, NeedId, Remapped, RequirementId } from "./need.js";
import type { Rules, Site, Subject } from "./need.js";
import type { Range } from "./range.js";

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
    /** [lld] Record the verified image of a remapped term, open or closed.
     * Reject conflicting witnesses for one substitution. */
    witness(this: mut<Terms>, subject: Id<Remapped>, actual: TypeId): void {
        design();
    }
    /** [lld] Compose the existing map with the caller's map. Return the
     * existing type when the program contains this exact substituted
     * constructor and arguments. Substitute callable inputs and result together,
     * retaining every access mode and result origin. Preserve the distinction between absent
     * substitutions, and keep the same answer for a later sealed lookup. Restore the original
     * term for identity, including after a permutation and its inverse. Replace each
     * verified closed subterm by its type before looking up the enclosing application.
     * Use the same normalization when a target reads a part of a sealed term. */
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
    /** [lld] The same substituted contract as Requirement. The interface of a member call,
     * or the second operand or destination of an operation. Null otherwise. */
    readonly contract: Subject | null;
    readonly term: TypeId;
    constructor(term: TypeId, contract: Subject | null) {
        design();
    }
}
export class Built {
    /** [lld] The same substituted contract as Requirement. The interface of a member call,
     * or the second operand or destination of an operation. Null otherwise. */
    readonly contract: Subject | null;
    readonly subject: Subject;
    readonly form: uint32;
    readonly parts: List<Supplier>;
    constructor(subject: Subject, contract: Subject | null, form: uint32, parts: owned<List<Supplier>>) {
        design();
    }
}
/** [lld] What the written call passes. It is the same for every application of the body, so it always exists, also where some application does not reach the call. */
/** [lld] A concrete answer is keyed by term, need and substituted contract.
 * For a constructed class method, term and contract name the checked implementation
 * as declared by the class. Built retains both arguments in the caller's binders.
 * A reached Choice has exactly the test for that whole term. An excluded row or another fact has none. */
export class Supplied {
    /** [lld] A primitive implementation and a method are mutually exclusive. Neither is present for a condition or an absent use. */
    primitive: PrimitiveWitness | null;
    /** [lld] The same substituted contract as Requirement. The interface of a member call,
     * or the second operand or destination of an operation. Null otherwise. */
    readonly contract: Subject | null;
    readonly term: TypeId;
    readonly need: NeedId;
    form: uint32 | null;
    readonly excluded: Site | null;
    /** [lld] The representative of the method or external group, both for
     * a direct call and for a hook or part supplied by a nested term.
     * Read the actual type from term, never from this representative. */
    answer: InstanceId | ExternalId | null;
    /** [lld] Only an explicit copy can have a generated structural body. Keep
     * its exact instance apart from a written operator in answer. A plain
     * read has neither. Excluded occurrences supply no implementation. */
    cloneBody: InstanceId | null;
    readonly test: TestAnswer | null;
    constructor(
        term: TypeId,
        need: NeedId,
        contract: Subject | null,
        form: uint32 | null,
        excluded: Site | null,
        answer: InstanceId | ExternalId | null,
        primitive: PrimitiveWitness | null,
        test: owned<TestAnswer | null>,
    ) {
        design();
    }
}

export class Unreachable implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly site: Site;
    readonly subject: Subject;
    /** [lld] The same substituted contract as Requirement. The interface of a member call,
     * or the second operand or destination of an operation. Null otherwise. */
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
