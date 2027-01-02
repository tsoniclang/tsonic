/** [lld] Internal declaration heads, substitution and propagation work.
 * Give range construction access to the exact question of each choice.
 * Calls with the same bounds can have different lexical alternatives.
 * Index explicit and implicit parts separately. A written method, a
 * primitive and a generated clone are mutually exclusive. Preserve the
 * checked answer across duplicate edges and exclude only absent cases.
 * Test growth on the graph of declarations. For a nested open argument,
 * follow direct calls to the declaration and bound calls through the member
 * of each admitted implementation. Mark expansion on a path back to its
 * owner. Visit each declaration once per walk, independently of applications. */
import type { InstanceId } from "../../../core/storage/key.js";
import type { Arguments } from "./substitution.js";
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Answer, Copy, End, Need, NeedId, Requirement, RequirementId } from "./need.js";
import type { Subject } from "./need.js";
import type { Ranges, Provider } from "./range.js";
import type { Needs } from "./sites.js";
import type { Language, Terms, Supplied } from "./answers.js";

/** [lld] Register each use under every declaration it reads. A change of head wakes
 * all dependent uses once, even if several changes occurred before the next visit. */
export class Work {
    constructor(count: uint32) {
        design();
    }
    ask(this: mut<Work>, use: NeedId): void {
        design();
    }
    take(this: mut<Work>): NeedId | null {
        design();
    }
    watch(this: mut<Work>, use: NeedId, source: DeclarationId): void {
        design();
    }
    changed(this: mut<Work>, source: DeclarationId): void {
        design();
    }
}

/** [lld] One entry per place, operation, subject and contract. Keep its number when
 * a later use demands a stronger answer. Increment revision for either kind of change. */
export class Heads {
    revision: uint32;
    constructor() {
        design();
    }
    /** [lld] Number of distinct rows, independent of the revision counter. */
    count(): uint32 {
        design();
    }
    at(id: RequirementId): borrow<Requirement, this> {
        design();
    }
    of(place: DeclarationId): IdList<Requirement> {
        design();
    }
    include(this: mut<Heads>, program: Program, facts: Questions, row: owned<Requirement>): RequirementId {
        design();
    }
}

/** [lld] Direct uses and nominal type formation have declaration owners. */
export function callee(program: Program, needs: Needs, need: Need): DeclarationId | null {
    design();
}

/** [lld] Keep the answer and its range together, including copy and end requests
 * introduced by construction of another supplier. */
export class Questions {
    readonly needs: borrow<Needs, needs>;
    ranges: Ranges;
    constructor(program: Program, needs: Needs, language: Language) {
        design();
    }
    need(id: NeedId): borrow<Need, this> {
        design();
    }
    answer(id: NeedId): Answer {
        design();
    }
    part(
        this: mut<Questions>,
        program: Program,
        language: Language,
        use: NeedId,
        own: DeclarationId,
        fact: NeedId | End | Copy,
        term: TypeId,
    ): NeedId {
        design();
    }
}

/** [lld] Placement on a type requires all free parameters to be available there. */
export function fits(program: Program, terms: Terms, subject: Subject, place: DeclarationId): boolean {
    design();
}
/** [lld] One binding environment for the selected root and all its arrows.
 * Apply both the receiver and the function's arguments. */
export function applicationArguments(
    program: Program,
    needs: Needs,
    root: InstanceId,
    declaration: DeclarationId,
): Arguments {
    design();
}

export function application(
    program: Program,
    needs: Needs,
    type: TypeId,
    values: mut<Arguments>,
): DeclarationId | null {
    design();
}
export function mapped(
    program: Program,
    needs: Needs,
    terms: mut<Terms>,
    subject: Subject,
    declaration: DeclarationId,
): Arguments {
    design();
}
export function implementation(program: Program, term: TypeId, need: Need): Provider | null {
    design();
}
/** [lld] The second subject to substitute. A member's interface on Call,
 * the right operand or conversion destination on Operate, the open tested pattern on Choice, null otherwise. */
export function bound(need: Need): Subject | null {
    design();
}
export function sameContract(a: Subject | null, b: Subject | null): boolean {
    design();
}
export function carries(program: Program, terms: mut<Terms>, contract: Subject | null, map: Arguments): Subject | null {
    design();
}
export function receiverNames(program: Program, method: DeclarationId): Arguments {
    design();
}

/** [lld] A copy or end introduced only by fields or arms starts conditional. */
export function fieldOperation(need: Need): boolean {
    design();
}

/** [lld] Reading a declaration retains its field operations. A matching copy or end
 * inherits the condition of the operation that requests it. While collecting the
 * end of a field, even a direct end inside its cleanup hook is conditional on
 * ending the field. An actual end activates both. Keep direct calls to that hook
 * and other uses independent. Merge at the receiving head by conjunction. */
export function conditional(facts: Questions, row: Requirement, operation: Request | null): boolean {
    design();
}

/** [lld] Carry the entire subject and contract after the same substitution.
 * Combine fieldOnly by conjunction independently of which answer survives. */
export class Request implements ImplicitlyCopyable {
    readonly id: NeedId;
    readonly subject: Subject;
    readonly onClass: boolean;
    readonly contract: Subject | null;
    readonly fieldOnly: boolean;
    constructor(id: NeedId, subject: Subject, contract: Subject | null, onClass: boolean, fieldOnly: boolean) {
        design();
    }
}
export function include(requests: mut<List<Request>>, program: Program, questions: Questions, request: Request): void {
    design();
}

/** [lld] Record one supplier per subject, need and contract. Reached uses take
 * precedence over omitted uses. Two different live answers for a key are an error.
 * Compare both the constant and ordered member list of a Choice. Construction updates cannot discard either. */
export class Suppliers {
    rows: List<Supplied>;
    constructor() {
        design();
    }
    at(term: TypeId, id: NeedId, contract: Subject | null): borrow<Supplied | null, this> {
        design();
    }
    record(this: mut<Suppliers>, row: owned<Supplied>): void {
        design();
    }
}

/** [lld] Transfer the inputs of implementations onto a contract after replacing
 * implementation parameters by their corresponding contract parameters. */
export class MethodInputs {
    constructor(program: Program) {
        design();
    }
    count(method: DeclarationId): uint32 {
        design();
    }
    at(method: DeclarationId, position: uint32): DeclarationId {
        design();
    }
}
export function methodArguments(program: Program, method: DeclarationId, contract: DeclarationId): Arguments {
    design();
}
