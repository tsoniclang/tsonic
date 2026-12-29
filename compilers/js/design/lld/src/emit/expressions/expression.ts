import type { ExpressionId } from "../frame/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import type { List } from "@platform/list";
import { design } from "../../../design.js";
import type {
    Literal,
    Read,
    Projection,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Fill,
    Interpolate,
    FunctionValue,
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import type { Point, ExpressionRef } from "@core/bodies/structure";
import type { uint32, mut } from "@platform/core";
import type { Event, Suspension, Use } from "@program/targets/control/events";
import type { Forward, Invocation, Submissions } from "@program/targets/control/bodies";
import type { Stored } from "../values/address.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Dispatch the selected expression directly. Keep recursion in this file and use native fragments for children requiring preparation. */
/** [lld] Read body.expression(use.expression) at the visit. Carry the Use to a staged receiver. Dispatch by its closed kind, passing Expression.kernel to the call or function value. Keep the parent site and pending context across each child. Pass location demand to forms that select the resulting operand. */
export function writeExpression(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    design();
}

/** [lld] Visit the expression once at this child position. Preserve the acquired result across the supplied Read.acquire or Projection.acquire transfer before observation. Observe a fresh task call with no retained root on acquisition before subsequent work, without observing copies of an existing handle. Observe with the supplied access and activation, preserving selectors, saves and handoff. Materialize before any change or non-silent completion of the observation. SelectOnly never fetches the occupant. A never operand has only its evaluation and failure, with no produced home or key. */
export function writeUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    design();
}

/** [lld] Observe a value operand without passing a replaceable location. For a split this is the actual sequence whose two views share storage. */
export function writeValue(frame: mut<Frame>, source: Source, use: Use): ExpressionId {
    design();
}

/** [lld] Spell the selected constant from its exact bits and active type, preserving negative zero and integer width. */
export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): Stored {
    design();
}

/** [lld] Read the named home or module constant under its use. For a selected location return its representation without loading it. */
export function writeRead(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Read): Stored {
    design();
}

/** [lld] Read the value of the base and select the part without lending the entire base. Evaluate an element selector once and perform its supplied bounds check. Carry fixed and shared field addresses into observation. Load the referent when another projection uses an address-valued field as its base. A terminal Deref of an address-valued field yields its stored pair instead. */
export function writeProjection(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Projection<Use>): Stored {
    design();
}

/** [lld] Evaluate the tested operand once. An empty set of matching alternatives or the never type yields false even for a tagged union. Branch on the selected arms using the representation of the closed union. */
export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): Stored {
    design();
}

/** [lld] Observe the child once and complete the cast’s own acquisition and conversion guard changes. Preserve numeric checks, selected delivery and supporting loans. */
export function writeCast(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Cast<Use>,
    passLocation: boolean,
): Stored {
    design();
}

/** [lld] Observe the left operand before the optional right. Use the closed operator, width, policy and check. Report the supplied numeric operator label at a failing check. Protect only the checked operation after its operands have been evaluated. */
export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): Stored {
    design();
}

/** [lld] Negate the single boolean operand without re-evaluating it. */
export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): Stored {
    design();
}

/** [lld] Evaluate both uses in order. Honor the subject, relation, representation and any address identity. */
export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): Stored {
    design();
}

/** [lld] Write every required effect in order at this operand, followed by its result. Failure skips the remainder. Discarded operands demand a value and never a location. */
export function writePrefix(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Prefix<Use>,
    passLocation: boolean,
): Stored {
    design();
}

/** [lld] Write the test once. Each arm already contains its conversion. Emit it directly, keeping any statements inside that arm. Use the conditional operator where both arms fit. Reserve a companion if either evaluated arm can deliver a key. A never arm throws before any assignment. */
export function writeConditional(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    passLocation: boolean,
): Stored {
    design();
}

/** [lld] Use the decisive value to spell && or ||. Keep preparation of the right child inside the nondecisive branch. */
export function writeShortCircuit(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): Stored {
    design();
}

/** [lld] Observe the left once and perform its decision. The two values already have the selected representation. A widening present arm is a Conditional with the selected Cast. Complete Coalesce.acquire once on the present arm after the decision. Use ?? when acquisition is silent and the remaining fallback is one expression. */
export function writeCoalesce(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Coalesce<Use>,
    passLocation: boolean,
): Stored {
    design();
}

/** [lld] Write an ordinary dense list literal for representation-preserving items when every part is a plain inline read or literal with silent acquisition, observation and installation. Spread only a dense list with AppendRange.whole and no growth grant. Other ranges use the actual source and remaining count. Adapt each initializer to its destination element or field type. In staged construction initialize the selected receiver with establish first, including a pending home and return that home's value. A save may name the very same receiver. Install each spread source in the group binding once through declare, reusing an identical save, then visit its fields in order. */
export function writeConstruct(frame: mut<Frame>, source: Source, use: Use, node: Construct<Use>): Stored {
    design();
}

/** [lld] Use the closed extent and element zero, independently allocating each mutable nested array. Zero extent evaluates no initializer. */
export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): Stored {
    design();
}

/** [lld] Convert the ordered parts at their own sites with width-correct formatting and concatenate text. */
export function writeInterpolate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Interpolate<Use>): Stored {
    design();
}

/** [lld] Take captures in order at creation. For a loan preserve the location pair or lexical reference, including a forwarded whole loan. Snapshot owned captures independently of shared source cells. Use the selected body identity and environment end. Capture a moved value independently of subsequent assignments. */
export function writeFunctionValue(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
    forward: Forward | null,
): Stored {
    design();
}

/** [lld] Evaluate callee, receiver and inputs once in order. Keep a failed argument inside its own region, then handoff and invoke. */
export function writeCall(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    kernel: Forward | Submissions | null,
): Stored {
    design();
}

/** [lld] Start at the selected point. Distinguish retained tasks from background admission, including the selected error reporter. Keep task creation outside the admission handler and notify the selected report function of admission or synchronous retirement failure once. */
export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): Stored {
    design();
}

/** [lld] Evaluate the task once. A direct unretained async invocation already returns its native promise. Otherwise detach an admitted task when present. Use the ready, pending and resumed paths with their exact turn, close and error requirements. */
export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): Stored {
    design();
}

/** [lld] Check delivery and complete only the successful outcome. A call is protected at invocation and completed once its result is in the selected home. A wait completes before resumption. Hold any outstanding native expression before explicit work. */
function delivery(frame: mut<Frame>, source: Source, event: Event, value: Stored): Stored {
    design();
}

/** [lld] Finish the open operation. Apply replacement at this point even without direct failure. Supply the prepared invocation to EndRange, whose own failed-end route governs removed contents. Protect an ordinary operation with its direct failure. Its caller handles success at the selected observation or delivery. */
export function protectedOperation(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    value: Stored,
    effect: boolean,
): Stored {
    design();
}

/** [lld] Finish a child use in recursive expressions or the iterative scalar spine. If the supplied save is the new whole owner being lent, establish it first. Otherwise observe then save. */
function observedUse(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    design();
}

/** [lld] Emit the required bound check at its selected reachable point using the supplied site. */
export function bounds(frame: mut<Frame>, source: Source, point: Point, base: ExpressionId | null): void {
    design();
}

/** [lld] Materialize unsaved inputs in order up to the current count before the next prefix, transfer, protected invocation or a non-positional use. Return the first position still to prepare. */
function holdInputs(frame: mut<Frame>, inputs: mut<List<Stored>>, first: uint32): uint32 {
    design();
}

/** [lld] Transfer a result directly to await, return or background. Keep the same observation, save and activation, with no extra rejection listener on the immediately handed task. */
export function transferUse(frame: mut<Frame>, source: Source, use: Use): Stored {
    design();
}

/** [lld] Read the two named decision outcomes in context. Return the only possible choice if the other is Impossible, otherwise null. */
export function knownDecision(frame: Frame, source: Source, point: Point | null): boolean | null {
    design();
}

/** [lld] For a tested use complete a distinct handoff installation before deciding. For a store use its point directly. Keep the test value across explicit changes and yes or no work, selecting by presence for coalescing. With silent paths keep the native conditional. */
export function decision(
    frame: mut<Frame>,
    source: Source,
    test: Use | Point,
    result: Stored,
    presence: boolean,
): Stored {
    design();
}

/** [lld] Evaluate the left operand once, preserving its value for the selected path. For a coalescing operation with explicit acquisition work place that work on the present branch. On the other branch run the fallback and assign the result. */
function shortcut(
    frame: mut<Frame>,
    source: Source,
    node: ShortCircuit<Use> | Coalesce<Use>,
    passLocation: boolean,
): Stored {
    design();
}

/** [lld] Evaluate and observe a child with the chosen ABI. The selected direct formal or a lexical capture can take the value without a pair. */
function operand(frame: mut<Frame>, source: Source, use: Use, passLocation: boolean): Stored {
    design();
}

/** [lld] Use the formal at this receiver-inclusive position in the closed invocation. List and slice actions use the evaluated collection. A dispatch receiver uses the evaluated interface view. Keep the selected location for whole exchange and carrier operations. Unknown, indirect and external calls retain their declared convention. */
function callInput(frame: mut<Frame>, source: Source, invocation: Invocation, use: Use, index: uint32): Stored {
    design();
}

/** [lld] Deliver the already observed operand to the closed target type after its use or transfer convention. Use represented from the selected saved owner type when present or the expression type otherwise. Preserve a single evaluation and the selected location ABI. A never expression has no value to convert. */
export function writeAs(frame: mut<Frame>, source: Source, use: Use, target: TypeId, value: Stored): Stored {
    design();
}
