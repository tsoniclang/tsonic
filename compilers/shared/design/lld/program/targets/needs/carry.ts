/** [lld]
 * Ask the target for each need and carry the requirements from a definition to its callers.
 * The worklist holds definitions with a new requirement. Visit the calls that a selected application
 * reaches. At each, put the arguments of the call in the place of the parameters:
 *   closed argument: the supplier is recorded and nothing goes on;
 *   open argument that the caller writes: ask supply with this term;
 *   a requirement that is itself Through: refer to this call and that requirement.
 * A chain of Through that contains one call twice grows. Ask supply with `grows`. A target must not
 * answer with a further Through then.
 * Ask each pair of need and range once and each pair of requirement and subject once. An answer that
 * depends on anything else is a fault of the target, and the order of work can then be seen in the output.
 * Requirements only increase and Separate only divides, so both reach their end.
 */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, borrow, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";
import type { Answer, Fact, Need, Requirement, RequirementId, Separate, Site, Through } from "./need.js";
import type { Range, Ranges } from "./range.js";
import type { Needs } from "./sites.js";

/** [lld] One thing that the caller has to have: a fact about a term of the caller, on the definition or on its class. */
export class Part implements ImplicitlyCopyable {
    readonly fact: Fact;
    readonly subject: TypeId;
    readonly onClass: boolean;
    constructor(fact: Fact, subject: TypeId, onClass: boolean) {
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
export interface Target {
    answer(need: Need, range: Range): Answer;
    /** [lld] An open term of the caller stands for the subject. */
    supply(need: Need, subject: TypeId | Through, grows: boolean): Supply | Separate;
    /** [lld]
     * Asked only for a need Shape that is separate: the number of the native form of this closed type.
     * Equal numbers share a body.
     */
    form(need: Need, actual: TypeId): uint32;
}

/** [lld] `none`: this application does not reach the call. */
export class NotReached implements ImplicitlyCopyable {}

/** [lld] The requirement of the caller, a closed term, or a form of the target with its parts in the caller. */
export class FromCaller implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        design();
    }
}
export class FromTerm implements ImplicitlyCopyable {
    readonly term: TypeId;
    constructor(term: TypeId) {
        design();
    }
}
export class Built {
    readonly form: uint32;
    readonly parts: IdList<Requirement>;
    constructor(form: uint32, parts: owned<IdList<Requirement>>) {
        design();
    }
}
export type Supplier = FromCaller | FromTerm | Built | NotReached;

export class Requirements {
    constructor(program: Program, selected: Selection, needs: Needs, ranges: owned<Ranges>, target: Target) {
        design();
    }
    at(id: RequirementId): borrow<Requirement, this> {
        design();
    }
    /** [lld] In the order of the head: first those of the class, then the own ones, each in the order of their needs. */
    of(own: DeclarationId): IdList<Requirement> {
        design();
    }
    /** [lld] One supplier for each requirement of the called definition, in its order. */
    supply(caller: InstanceId, call: Site): borrow<List<Supplier>, this> {
        design();
    }
    /** [lld] The needs that divide the applications of this definition. */
    separate(own: DeclarationId): IdList<Need> {
        design();
    }
}
