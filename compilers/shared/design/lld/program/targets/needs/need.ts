/** [lld]
 * The facts about a generic definition, and what a target answers to them. The list of facts is closed.
 * A fact names something in the source. It never names a target, a library or an ability of a language.
 * One need is one definition, one fact and one subject. Several sites can have the same need.
 * See definitions.md.
 */
import { design } from "../../../design.js";
import type { Id } from "../../../base/identity/id.js";
import type { BindingRef, Point } from "../../../core/bodies/structure.js";
import type { OpenForm } from "../../../types/builtins/open-numbers.js";
import type { InstanceKey, OverloadKey, RequirementKey } from "../../../core/storage/key.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Target } from "../control/bodies.js";
import type { Program } from "../../rows/program.js";

/** [lld] Identify an input of the open signature, or the result for null, by its checked scalar parameter. Preserve every repeated position and never infer a match from the supplied value. */
export function overloadSelector(program: Program, key: OverloadKey, input: uint32 | null): uint32 | null {
    design();
}

/** [lld] Return the subject of a written projection to its scalar base. No representation inference. */
export function baseSubject(program: Program, type: TypeId): TypeId | null {
    design();
}

/** [lld] Read the source type supplying a selector in a corresponding signature, removing a scalar base projection only after locating the input. Missing selector positions contradict checked coverage. */
export function overloadSubject(program: Program, key: OverloadKey, signature: TypeId, selector: uint32): TypeId {
    design();
}

export type NeedId = Id<Need>;
export type RequirementId = Id<Requirement>;

/** [lld] A class or record field or union alternative by its position in the checked declaration. */
export class FieldSite implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }
}

/** [lld] One input by its position, the receiver first. Null is the result. Keep the declaring member for a contract head. */
export class HeadSite implements ImplicitlyCopyable {
    readonly input: uint32 | null;
    readonly member: DeclarationId | null;
    constructor(input: uint32 | null, member: DeclarationId | null) {
        design();
    }
}

/** [lld] One step of the cleanup at one exit of the joined body. */
export class ExitSite implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly step: uint32;
    constructor(entry: uint32, step: uint32) {
        design();
    }
}

/** [lld]
 * Where a need stands. The path is zero in the function itself and otherwise one more than the number
 * of the arrow in the whole template. That number stays when an application drops another arrow.
 * A point has the phase, so the conversion of a result and the call before it are two sites.
 * Several needs can share a site. Ask for a site always together with a need.
 */
export class Site implements ImplicitlyCopyable {
    readonly path: uint32;
    readonly at: Point | BindingRef | ExitSite | FieldSite | HeadSite;
    constructor(path: uint32, at: Point | BindingRef | ExitSite | FieldSite | HeadSite) {
        design();
    }
    /** [lld] In a single written definition compare the path and kind, including the owner of a local,
     * the phase of a point and both the entry and step of a cleanup. */
    same(other: Site): boolean {
        design();
    }
}

/** [lld]
 * `target` is the checked reference of the call: a body, a native or machine operation, a slot or a function
 * value. `open` is its application or requirement as the source writes it, null for the last two.
 * A call target can own a list, so this is no copyable row. Only the need owns it and others use the NeedId.
 * Two calls are the same need if their open keys are the same. Without one, compare the targets.
 */
export class Call {
    readonly target: Target;
    readonly open: InstanceKey | RequirementKey | OverloadKey | null;
    constructor(target: owned<Target>, open: InstanceKey | RequirementKey | OverloadKey | null) {
        design();
    }
}

/** [lld] The form of the checked source operation. Keep an unsigned shift even when it becomes
 * an ordinary shift for a particular domain. Keep wrapping and ordinary operators distinct.
 * The subject of a conversion is its source. The form supplies its destination as `second`.
 * Pass a right operand type only for a binary operation. Only a unary operation has no second type.
 * Closed domains, faults and failure paths belong to coverage at the site. */
export class Operate implements ImplicitlyCopyable {
    readonly operation: OpenForm;
    readonly second: TypeId | null;
    /** [lld] When only the destination varies it owns the need.
     * The second term then names the fixed input of the conversion. */
    readonly destinationFirst: boolean;
    constructor(operation: OpenForm, right: TypeId | null, fixedInput: TypeId | null) {
        design();
    }
    /** [lld] Compare the open forms and the second types. The subject is compared by the need. */
    same(other: Operate): boolean {
        design();
    }
}

export class Copy implements ImplicitlyCopyable {
    readonly explicit: boolean;
    constructor(explicit: boolean) {
        design();
    }
}

export class End implements ImplicitlyCopyable {}

/** [lld] A loan of the subject that an input takes, a place keeps or the result returns. */
export class Lend implements ImplicitlyCopyable {
    readonly writes: boolean;
    constructor(writes: boolean) {
        design();
    }
}

/** [lld] A number, a flag or the identity of a type, known at compile time for each application. */
export class Constant implements ImplicitlyCopyable {
    readonly identity: boolean;
    constructor(identity: boolean) {
        design();
    }
}

export class Shape implements ImplicitlyCopyable {}

/** [lld] A checked type question, including the whole disposal of a discarded
 * result when the declaration allows both tasks and ordinary values. In that
 * case the answer consumes the operand once. True detaches with the report
 * and false ends the ordinary value. Absence identifies a single null arm,
 * independent of the subject's layout. An ordinary numeric condition is no choice.
 * The pattern is the open condition or canonical tested alternatives. It is null when closed. */
export class Choice implements ImplicitlyCopyable {
    readonly point: Point;
    readonly test: uint32;
    readonly disposal: boolean;
    readonly absence: boolean;
    readonly pattern: TypeId | null;
    constructor(point: Point, test: uint32, disposal: boolean, absence: boolean, pattern: TypeId | null) {
        design();
    }
}

export type Fact = Call | Operate | Copy | End | Lend | Constant | Shape | Choice;

/** [lld]
 * `subject` is a term as the source of this definition writes it. Keep the sites in source order.
 * `own` is the declaration: a function, method, class or record alias.
 */
export class Need {
    readonly own: DeclarationId;
    readonly fact: Fact;
    readonly subject: TypeId;
    sites: List<Site>;
    constructor(own: DeclarationId, fact: owned<Fact>, subject: TypeId, sites: owned<List<Site>>) {
        design();
    }
}

/** [lld] The name of a heading in the design of the target. */
export class Rule {
    readonly heading: string;
    constructor(heading: string) {
        design();
    }
}

/** [lld] All rules of one target, once each. The target makes the table and its answers refer to it. An architecture test compares it with the headings in both directions. */
export class Rules {
    constructor() {
        design();
    }
    add(this: mut<Rules>, heading: string): Id<Rule> {
        design();
    }
    at(id: Id<Rule>): borrow<Rule, this> {
        design();
    }
}

/** [lld] Level 1. */
export class Native implements ImplicitlyCopyable {}

/** [lld] Level 2. The rule says why level 1 fails. */
export class Parameter implements ImplicitlyCopyable {
    readonly rule: Id<Rule>;
    constructor(rule: Id<Rule>) {
        design();
    }
}

/** [lld] One body, with any extra requirement justified by its rule. */
export type Answer = Native | Parameter;

/** [lld]
 * A term of another definition with its parameters replaced: `term` as that definition writes it, and for
 * each parameter in it, in order, what it is here. It is complete by itself: a target needs no lookup to read it.
 * Keep one of each. Two are the same if the term and all arguments are the same. If the source of this
 * definition writes the same term itself, use that term instead.
 */
export class Remapped {
    readonly term: TypeId;
    readonly arguments: List<Subject>;
    constructor(term: TypeId, arguments_: owned<List<Subject>>) {
        design();
    }
}

/** [lld] A term that this definition writes, or a remapped one. */
export type Subject = TypeId | Id<Remapped>;

/** [lld]
 * What the head of a definition has to have. `place` is the definition itself or its class.
 * `need` is the need that began it, in this definition or in one that it calls.
 * The contract on a Call is the interface type. On Operate it is the second operand
 * or the destination of a conversion. Keep it even when it equals the subject.
 * Substitute it with the subject in the caller. The original fact stays in source coordinates.
 * On Choice carry the open pattern with the subject. A test of fixed alternatives
 * or of disposal has no second type. Swapping binders may leave the subject
 * unchanged while changing which alternative is selected.
 * fieldOnly starts true only on field or arm copies and ends. A head retains it
 * while every route to the same requirement is conditional on that operation.
 * It does not alter the identity of a requirement or remove its proof.
 * Two requirements of a definition are one if their fact, place, subject and substituted bound are the same. Keep the stronger answer.
 */
export class Requirement {
    readonly own: DeclarationId;
    readonly place: DeclarationId;
    readonly need: NeedId;
    readonly subject: Subject;
    readonly contract: Subject | null;
    readonly answer: Answer;
    fieldOnly: boolean;
    constructor(
        own: DeclarationId,
        place: DeclarationId,
        need: NeedId,
        subject: Subject,
        contract: Subject | null,
        answer: Answer,
        fieldOnly: boolean,
    ) {
        design();
    }
}
