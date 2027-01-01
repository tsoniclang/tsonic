/** [lld]
 * Owns: Expression children U, bound call targets C and suspension answers W
 * Excludes: Expression recovery from verification steps
 * A dynamic named conversion is an ordinary Call. A known one becomes
 * a Literal after its required calculation succeeds. The successful
 * transfer in the made body and explicit base extraction use Cast with
 * no numeric change or interface delivery. Keep the distinct source and
 * result identities. The writer has no condition to reconstruct.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { CompareSubject, NumericConversion, NumericOperation, Relation } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../storage/constant.js";
import type { BodyId, DeliveryId, ExternalId, ModuleConstantId } from "../storage/key.js";
import type { BindingRef, Point } from "./structure.js";

/** [lld] A selected constant, including a folded computation. */
export class Literal implements ImplicitlyCopyable {
    /** [lld] Identity in the program's constant table. */
    readonly constant: ConstantId;
    /** [lld] Write of a materialized constant. Null for a direct literal. */
    readonly install: Point | null;

    constructor(constant: ConstantId, install: Point | null) {
        design();
    }
}

/** [lld] Access a named or generated root. */
export class Read implements ImplicitlyCopyable {
    /** [lld] Local storage or a module constant. */
    readonly root: BindingRef | ModuleConstantId;
    /** [lld]
     * Exact Acquire phase of this access, null if it has none. Apply
     * its transfer and cleanup changes once, even when a later operand
     * fails before the parent accepts the value. Keep the observation
     * and the parent's handoff at their own points.
     */
    readonly acquire: Point | null;

    constructor(root: BindingRef | ModuleConstantId, acquire: Point | null) {
        design();
    }
}

/** [lld] Select a field of a single closed layout. */
export class Field implements ImplicitlyCopyable {
    /** [lld] Position in that layout. */
    readonly position: uint32;

    constructor(position: uint32) {
        design();
    }
}

/** [lld] Map one alternative of a shared field to its layout. */
export class Member implements ImplicitlyCopyable {
    /** [lld] Closed member of the union. */
    readonly type: TypeId;
    /** [lld] Field position, absent for a member without physical storage. */
    readonly field: uint32 | null;

    constructor(type: TypeId, field: uint32 | null) {
        design();
    }
}

/** [lld] Project the same field from different closed alternatives. */
export class SharedField {
    /** [lld] Common field spelling. */
    readonly name: string;
    /** [lld] Selected projection type. */
    readonly type: TypeId;
    /** [lld] Layout position for each closed member. */
    readonly members: List<Member>;

    constructor(name: owned<string>, type: TypeId, members: owned<List<Member>>) {
        design();
    }
}

/** [lld] Select the payload of the checked alternative. */
export class ArmValue implements ImplicitlyCopyable {
    /** [lld] Type of the active arm. */
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

/** [lld] Select an indexed place or value. */
export class Element<U> {
    /** [lld] Index evaluated once before access. */
    readonly selector: origins<U, selector>;
    /** [lld] Site of the checked bound or its proof. */
    readonly bounds: Point;

    constructor(selector: owned<U>, bounds: Point) {
        design();
    }
}

/** [lld] Follow a selected loan to its referent. */
export class ThroughLoan implements ImplicitlyCopyable {}

/** [lld] Select one component of an evaluated base. */
export class Projection<U> {
    /** [lld] Source of the selected component. */
    readonly base: origins<U, base>;
    /** [lld] Chosen projection with any computed selector. */
    readonly part: origins<Field | SharedField | ArmValue | Element<U> | ThroughLoan, part>;
    /** [lld]
     * The component's own Acquire point after successful selection,
     * null when absent. A base or selector's acquisition stays there.
     */
    readonly acquire: Point | null;

    constructor(
        base: owned<U>,
        part: owned<Field | SharedField | ArmValue | Element<U> | ThroughLoan>,
        acquire: Point | null,
    ) {
        design();
    }
}

/** [lld]
 * Test membership against closed alternatives. A retained subject has
 * one acquisition write at value.take. Its published save identifies
 * the binding read in the corresponding arm.
 */
export class TypeTest<U> {
    /** [lld] Subject evaluated before the test. */
    readonly value: origins<U, value>;
    /** [lld] Permitted alternatives. */
    readonly types: List<TypeId>;

    constructor(value: owned<U>, types: owned<List<TypeId>>) {
        design();
    }
}

/** [lld] The operand handoff is the conversion itself, including its failure outcome. */
export class Cast<U> {
    /** [lld] Source with its original support. */
    readonly value: origins<U, value>;
    /** [lld] Width and conversion rule for a numeric change. */
    readonly numeric: NumericConversion | null;
    /** [lld] Selected interface evidence when required. */
    readonly delivery: DeliveryId | null;

    constructor(value: owned<U>, numeric: NumericConversion | null, delivery: DeliveryId | null) {
        design();
    }
}

/** [lld] Perform a numeric operation in the selected domain. */
export class Scalar<U> {
    /** [lld] First or sole operand. */
    readonly left: origins<U, left>;
    /** [lld] Chosen operator and overflow policy. */
    readonly operation: NumericOperation;
    /** [lld] Second operand for a binary operation. */
    readonly right: origins<U | null, right>;
    /** [lld] Actual computation, including failure of an operator closed from a call. */
    readonly compute: Point;

    constructor(left: owned<U>, operation: NumericOperation, right: owned<U | null>, compute: Point) {
        design();
    }
}

/** [lld] Compute logical negation. */
export class Negate<U> {
    /** [lld] Boolean input observed once. */
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        design();
    }
}

/** [lld] Compare two values in the selected domain. */
export class Compare<U> {
    /** [lld] First observation. */
    readonly left: origins<U, left>;
    /** [lld] Chosen equality or ordering test. */
    readonly relation: Relation;
    /** [lld] How the selected operands compare. */
    readonly subject: CompareSubject;
    /** [lld] Second observation. */
    readonly right: origins<U, right>;

    constructor(left: owned<U>, relation: Relation, subject: CompareSubject, right: owned<U>) {
        design();
    }
}

/** [lld] Preserve required evaluations at the original operand position. */
export class Prefix<U> {
    /** [lld]
     * Ordered uses, each of which can fail or incur a duty before the next use.
     * When an operand prevents a call from being reached, Prefix holds the earlier operands
     * in effects (empty only if the first operand stops) and the stopping operand in result.
     */
    readonly effects: origins<List<U>, effects>;
    /** [lld] Evaluated only on normal completion of the entire prefix. */
    readonly result: origins<U, result>;

    constructor(effects: owned<List<U>>, result: owned<U>) {
        design();
    }
}

/** [lld]
 * Exact Install of the joined result by predicate answer. A null point
 * means there is no result slot or that arm cannot deliver a value.
 * Run only the taken arm's installation, after producing its value and
 * before consuming the join. Observation, acquisition and handoff do
 * not identify this write. Both arms can change the same guard.
 */
export class ArmInstalls implements ImplicitlyCopyable {
    readonly yes: Point | null;
    readonly no: Point | null;

    constructor(yes: Point | null, no: Point | null) {
        design();
    }
}

/** [lld] Compute a value from exactly one chosen arm. */
export class Conditional<U> {
    /** [lld] Predicate with the exact decision point. */
    readonly test: origins<U, test>;
    /** [lld] Value evaluated on true. */
    readonly yes: origins<U, yes>;
    /** [lld] Value evaluated on false. */
    readonly no: origins<U, no>;
    /** [lld] Select by the truth of test. */
    readonly installs: ArmInstalls;

    constructor(test: owned<U>, yes: owned<U>, no: owned<U>, installs: ArmInstalls) {
        design();
    }
}

/** [lld] Evaluate only the operands required for a boolean result. */
export class ShortCircuit<U> {
    /** [lld] First observation and decision. */
    readonly left: origins<U, left>;
    /** [lld] Result that skips the right side. */
    readonly decisive: boolean;
    /** [lld] Operand executed only for the nondecisive result. */
    readonly right: origins<U, right>;
    /** [lld] Select by left. The skipped right belongs to yes for || and no for &&. */
    readonly installs: ArmInstalls;

    constructor(left: owned<U>, decisive: boolean, right: owned<U>, installs: ArmInstalls) {
        design();
    }
}

/** [lld]
 * Supply a fallback only for a null result. The present alternatives
 * are unchanged, even if the result can also be null. A widening of
 * the present payload belongs to a Cast in an explicit arm
 * of Conditional, even if a target uses identical native representations.
 */
export class Coalesce<U> {
    /** [lld] One observation used for the decision and the present value. */
    readonly left: origins<U, left>;
    /** [lld] Value evaluated on the absent arm. */
    readonly fallback: origins<U, fallback>;
    /** [lld]
     * Exact Acquire of the present payload, null when that arm has none.
     * Apply its transfer and duty changes once after the presence decision
     * and before delivering the value. Never run it on the fallback path.
     */
    readonly acquire: Point | null;

    /** [lld] The present result uses yes, the fallback uses no. */
    readonly installs: ArmInstalls;

    constructor(left: owned<U>, fallback: owned<U>, acquire: Point | null, installs: ArmInstalls) {
        design();
    }
}

/** [lld] A single construction step. */
export class Initializer<U> {
    /** [lld] Selected field or ordinal in construction order. */
    readonly position: uint32;
    /** [lld] Value evaluated before installation. */
    readonly value: origins<U, value>;
    /** [lld] Handoff to the receiver. A record field, including one from a spread, and a
     * fixed array element install at Construct.complete. A leading list run installs together
     * at its ArrayBuild. Later pushes and generated clone writes install individually.
     */
    readonly install: Point;

    constructor(position: uint32, value: owned<U>, install: Point) {
        design();
    }
}

/** [lld] Evaluate one list spread, append by its selected access and reserve the remaining individual elements. */
export class AppendRange<U> {
    /** [lld] Input whose use chooses borrowed or consuming append. */
    readonly source: origins<U, source>;
    /** [lld] Later individual elements requiring capacity. */
    readonly remaining: uint32;
    /** [lld] Append point after evaluating this source. */
    readonly install: Point;

    /** [lld]
     * True when source is the unchanged whole list at this append. In that
     * case source directly names the list use, evaluated once. A compiler
     * adapter that only forms its full range is proof evidence, never a
     * second executable child. Require no independent observable invocation,
     * check, saved intermediate, transfer or failure in that adapter.
     * Otherwise source is the actual range use and whole is false. Preserve
     * the list's observation, support, access and install on either path.
     * This does not grant mutation or waive the element copy contract.
     */
    readonly whole: boolean;

    constructor(source: owned<U>, remaining: uint32, install: Point, whole: boolean) {
        design();
    }
}

/** [lld] Bind the source once even when a later field replaces all of its public fields. */
export class FieldGroup<U> {
    /** [lld] Record or class evaluated once. */
    readonly source: origins<U, source>;
    /** [lld] Storage shared by field projections. */
    readonly binding: BindingRef;
    /** [lld] Ordered surviving installations from this source. */
    readonly fields: origins<List<Initializer<U>>, fields>;
    /** [lld]
     * Every output binding of this source's Unpack in source layout
     * order. Includes parts replaced before installation, which remain
     * subject to their checked ends. Empty for a loan or no unpack.
     * The list identifies storage and never schedules installations.
     */
    readonly parts: List<BindingRef>;

    constructor(
        source: owned<U>,
        binding: BindingRef,
        fields: owned<List<Initializer<U>>>,
        parts: owned<List<BindingRef>>,
    ) {
        design();
    }
}

/** [lld] Each part is visited in source order. A spread may install zero, one or many members. */
export type ConstructionPart<U> = Initializer<U> | AppendRange<U> | FieldGroup<U>;

/** [lld] Assemble an aggregate with prefix cleanup. */
export class Construct<U> {
    /** [lld] Storage under construction. */
    readonly receiver: BindingRef;
    /** [lld] Evaluate parts in order. Each saved part stays in its own binding until
     * its group installs, including when a later evaluation fails or waits. After conversion
     * the converted owner is the one that waits. A record spread takes its source once
     * at acquisition. Its selected outputs wait for the record's assembly.
     * A completed group belongs to the receiver through any later failing append.
     */
    readonly parts: origins<List<ConstructionPart<U>>, parts>;
    /** [lld] Point where the entire aggregate is available. */
    readonly complete: Point;

    constructor(receiver: BindingRef, parts: owned<List<ConstructionPart<U>>>, complete: Point) {
        design();
    }
}

/** [lld] Initialize every element to zero. The closed array type supplies extent and element type. */
export class Fill implements ImplicitlyCopyable {}

/** [lld] Evaluate and combine the written pieces. */
export class Interpolate<U> {
    /** [lld] Text fragments and converted values in source order. */
    readonly parts: List<U>;

    constructor(parts: owned<List<U>>) {
        design();
    }
}

/** [lld] Bind a callable with its selected captures. */
export class FunctionValue<U> {
    /** [lld] Resolved function, closure or external contract. */
    readonly functionId: BodyId | ExternalId;
    /** [lld] Capture uses in acquisition order. */
    readonly captures: origins<List<U>, captures>;
    /** [lld] Creation of the function value even when there are no captures. */
    readonly complete: Point;

    constructor(functionId: BodyId | ExternalId, captures: owned<List<U>>, complete: Point) {
        design();
    }
}

/** [lld] The transfer of prepared arguments precedes invocation on the same call. */
export class CallPoints implements ImplicitlyCopyable {
    readonly bounds: Point | null;
    readonly handoff: Point;
    readonly invoke: Point;

    constructor(handoff: Point, invoke: Point, bounds: Point | null) {
        design();
    }
}

/** [lld] A written or implicit invocation with an explicit handoff. */
export class Call<U, C> {
    /** [lld] Resolved target including a machine instruction when selected. */
    readonly target: origins<C, target>;
    /** [lld] Callable expression for a value call. */
    readonly callee: origins<U | null, callee>;
    /** [lld] Receiver use when present. */
    readonly receiver: origins<U | null, receiver>;
    /** [lld] One child per formal after rest gathering or forwarding. */
    readonly inputs: origins<List<U>, inputs>;
    /** [lld] Pre-handoff index check of this call, null when none. Failure keeps the inputs with the caller. */
    readonly bounds: Point | null;
    /** [lld] Last caller responsibility before entering the callee. */
    readonly handoff: Point;
    /** [lld] Call point whose failure follows handoff. */
    readonly invoke: Point;

    constructor(
        target: owned<C>,
        callee: owned<U | null>,
        receiver: owned<U | null>,
        inputs: owned<List<U>>,
        points: CallPoints,
    ) {
        design();
    }
}

/** [lld] Begin the selected work according to its execution contract. */
export class Start<U> {
    /** [lld] Task or selected work to start. */
    readonly task: origins<U, task>;
    /** [lld] Whether responsibility transfers to background execution. */
    readonly background: boolean;

    constructor(task: owned<U>, background: boolean) {
        design();
    }
}

/** [lld] Observe a task completion at a single wait site. */
export class Wait<U, W> {
    /** [lld] Task acquired before suspension. */
    readonly task: origins<U, task>;
    /** [lld] Timing, delivery and close facts. */
    readonly waiting: origins<W, waiting>;

    constructor(task: owned<U>, waiting: owned<W>) {
        design();
    }
}

/** [lld] The expression alternatives shared between formation and closed selection. */
export type ExpressionKind<U, C, W> =
    | Literal
    | Read
    | Projection<U>
    | TypeTest<U>
    | Cast<U>
    | Scalar<U>
    | Negate<U>
    | Compare<U>
    | Prefix<U>
    | Conditional<U>
    | ShortCircuit<U>
    | Coalesce<U>
    | Construct<U>
    | Fill
    | Interpolate<U>
    | FunctionValue<U>
    | Call<U, C>
    | Start<U>
    | Wait<U, W>;
