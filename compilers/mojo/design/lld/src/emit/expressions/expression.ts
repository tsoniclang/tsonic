/** [lld]
 * Owns: Typed expression recursion and the consumption of each operand at its use.
 * Excludes: Inferring effect order, rights or backing. A function value never enters the referenced body.
 */

import { design } from "../../../design.js";
import { type ExpressionRef, samePoint, type Point } from "@core/bodies/structure";
import { type ExpressionId, integer, list, take, binary, member, load } from "../frame/expression.js";
import { type uint32, type mut, is, move } from "@platform/core";
import type { List } from "@platform/list";
import { type Use, MoveValue, SelectOnly, Lend, type Suspension } from "@program/targets/control/events";
import { type Frame, exposed, holding } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import {
    FunctionValue,
    type ThroughLoan,
    SharedField,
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
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import { takeOwner, readInput, observe, save } from "./places.js";
import { complete } from "../statements/exits.js";
import { decide } from "../frame/signals.js";
import { tagged, absence, scalar } from "../../layout/union.js";
import { constantLoan, kept, inMemory } from "../values/constant.js";
import { armPlace, sharedPlace } from "../values/unions.js";
import type { TypeId } from "@types/rows/type-rows";
import { test } from "../values/union.js";
import { typedAs, single, convert, relation, operands } from "../values/number.js";
import { deviceLoan, deviceRead } from "../adapters/checks.js";
import { callInput, prepareCall, handoff, invoke, formalInput } from "./calls.js";
import { Forward, type Invocation } from "@program/targets/control/bodies";
import { identity } from "../../layout/class.js";
import type { Block } from "../../tree/block.js";
import { absent } from "../../tree/literal.js";
import { If, Evaluate } from "../../tree/statement.js";
import { retained } from "../adapters/roots.js";
import { armOut } from "../values/arm.js";
import { filled } from "../values/array.js";
import { join } from "../values/text.js";
import { view } from "../values/view.js";

/** [lld] Visit this child at its source position. A Lend with an owned Use.save fills that backing before observing the loan. Use the saved place directly and never move the backing into the borrower. Apply observe, save, selectors, support, activation, decision and handoff as given. When a collection receiver is itself the selected save, the constructed home already exists. Pass that home to the consumer once. Carry an owned saved argument by move at handoff. A SelectOnly use of a saved result or a constructed receiver selects its home even if the home holds an owned value. Only a consuming use may move it. A void or stopped child has no native value. A stored loan or loan-returning call supplies its exposed place. Preserve the address of a selected loan field for installation. Observe an optional arm through value() on a read. A moving use takes the initialized arm once through take(). The projection delivers the owned result and observe must not take it again. Save a successful call result before its invoke cleanup can name the saved binding. Preserve the point order of invocation, observation and handoff. A wait with a driver-owned home completes invocation directly. For a copied observation lent through a saved read, install the selected wholeBacking owner first. Borrow only that saved place. An owned operand with a read destination must likewise supply addressable storage. A selected save can be a wider owner than the operand. Convert to its actual declared union at the saving site, before a loan is taken. Use a named whole backing for a copied or moved value passed as a loan even with no separate saved operand. Preserve its lifetime through the last access. */
export function writeUse(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId | null {
    design();
}

/** [lld] A false Expression.reachable omits this evaluation and produces no value. It says nothing about a reachable evaluation that cannot return. Read body.expression(id) and dispatch its selected kind, carrying the exact type, site and events. Never visit another operand to predict placement. On a successful read or projection complete its own non-null acquire once, before the enclosing observation or handoff. Record each test at its own operation with decide. Only shared grants implicit sequencing credit. A skipped form gets no credit. */
export function writeExpression(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Evaluate the captures of a function value once, in their order, with the mode of each capture. */
export function captureValues(reading: Reading, frame: mut<Frame>, node: FunctionValue<Use>): IdList<Expression> {
    design();
}

/** [lld] Demand a native value for this operand and reject an absent result. */
export function required(reading: Reading, frame: mut<Frame>, use: Use): ExpressionId {
    design();
}

/** [lld] A run of alternative keys is one short-circuit search. Evaluate the next key only on a miss and complete the reached tests in reverse order before the joint decision. */
export function writeKeys(reading: Reading, frame: mut<Frame>, keys: List<Use>, at: uint32, found: ExpressionId): void {
    design();
}

/** [lld] Evaluate and observe one operand. At a presence test leave the saved value in its selected home until the present arm takes it. For ordinary delivery transfer a consuming saved operand to its consumer. Never defer the observation itself. Use the stored type for the transfer after a save. Even a null or scalar arm may now be inside a noncopyable owner. Read Literal.install and FunctionValue.complete once the native value is available. Preserve the handoff of a cast, Scalar.compute, and the separate Use.convert before its consumer. A point shared with observation is completed once. A discarded call result can have one point for both Call.invoke and Use.observe (135). Bind its result before the completion. Compare the supplied points with samePoint and complete that shared point once at observation. Distinct invocation and observation points remain ordered. For list.pop() the removed owner must end once before the next statement. */
function receiveUse(reading: Reading, frame: mut<Frame>, use: Use, inspect: boolean): ExpressionId | null {
    design();
}

/** [lld] Dispatch one reachable form. The caller owns inline sequencing after the native form is written. */
function writeExpressionForm(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Use the selected constant id and expression type for exact bits, text or a module accessor. Give each untyped numeric literal its selected width with typedAs before native inference, overload selection or optional injection. Leave already constructed native values intact. An operand taken as a place must use constantLoan before any copy. This keeps an aggregate in its selected static or kept home and gives a text literal a String home. Plain register constants remain immediate. Use a constant place also when its observation saves directly into a read binding. Use Use.literalLoanEscapes for native confinement. A literal retained in a frame requires stable storage. */
function writeLiteral(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Literal,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Name the selected binding or module constant. The incoming use supplies the access and time of the read. A module constant uses the same storage decision as its declaration. Call kept with the declared maker for a retained value and inMemory with the named static aggregate. Materialize a module text used as a loan in the routine prefix. */
function writeRead(frame: mut<Frame>, id: ExpressionRef, node: Read, use: Use | null): ExpressionId | null {
    design();
}

/** [lld] Visit the base before its chosen field, shared member, arm, through-loan or checked selector. A SelectOnly field with a supplied destination place names the storage slot. For an intermediate base, expose the held loan before addressing the next member. The native pointer projection does not copy or move the pointee. ThroughLoan keeps the exposed place of its base. Native inputs name their referent directly and a stored loan is already opened by local or field selection. Do not repeat an effectful index. A projected absence evaluates its base but has no payload to unbox. A device bound check returns its predicate to this projection. Use deviceRead for a selected value and deviceLoan for an address or destination so an invalid access never forms an out-of-bounds address. Only a MoveValue extracts an arm destructively. A field-discriminated sum exposes its actual payload for a read, with one pointer load only when the native read carrier stores that arm indirectly. An owned arm in a box uses at for a read. For a MoveValue from a selected tagged owner pass that owner by move to the consuming arm method. Use takeOwner for a selected place, with no second transfer of a base that has already moved. This includes a selected optional in a Keep. Vacate the whole owner before extracting its payload with armOut so the selected end sees an empty home. For a SharedField use sharedPlace. Read a nonmoving arm with armPlace using the delivered carrier. For an index into a packed path, perform the prescribed bounds check and retain the single selector for both the old value and a possible update. */
function writeProjection(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Projection<Use>,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Read the operand once and test the selected closed alternatives against its native tag. Test a saved operand through its home. The test cannot transfer the saved owner before the selected branch reads it. Complete the supplied operand handoff after testing the tag. If it has a completed cleanup path, materialize the truth value first so no expression uses an owner after that cleanup. The decision belongs to the consumer. */
function writeTypeTest(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: TypeTest<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Read the native fault site only for an occurrence with a selected fault check. Wrapping integer casts and exact widening without a check use the native conversion. Use the given conversion or delivery. Preserve its width, fault, origin and actual interface object. Use the operand handoff as the conversion point. Attach the fault site only where that event has a check. */
function writeCast(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Cast<Use>): ExpressionId | null {
    design();
}

/** [lld] Visit left before the optional right. Preserve Use.save for the left value before a conflicting right evaluation. Shared owns the conflict decision. Render the closed numeric operation with its policy and original failure site. Read Scalar.compute directly for unary and binary operations. Complete it after the checked or plain operation. */
function writeScalar(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
    design();
}

/** [lld] Negate the one supplied truth value once. */
function writeNegate(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Negate<Use>): ExpressionId | null {
    design();
}

/** [lld] Preserve the relation and subject domain, including signedness, text and identity. An unsaved copy operand of a comparison with no intervening work is a native read. Preserve the observe event. Compare text by read access. Only a second owner requires a copy. */
function writeCompare(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Compare<Use>): ExpressionId | null {
    design();
}

/** [lld] Emit each required effect in order inside this operand before visiting result. A failed effect skips the remaining children. A stopped result propagates absence even when the parent prefix has a non-void result type. */
function writePrefix(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Prefix<Use>): ExpressionId | null {
    design();
}

/** [lld] Emit only the selected child on each edge and join the native value once. For an address result, join the representation of the loan selected by the arm mode. Store the address in each live arm and expose the selected place again at the join. This also applies to a nullable choice and a conditional selection of a slice. When a child has no reachable entry, preserve the evaluated test before the single remaining arm and its handoff. Do not open a two-way join. Each branch includes its own selected Cast when conversion is needed. Store the already converted value with the join holding and leave a statically selected value in that form. Reserve the supplied result loan backings outside the alternatives after evaluating the first operand. A single live arm needs no extra scope. Use test.decision and installs.yes or installs.no on the corresponding store. Complete a reachable join once after the selected branch. A proved single arm retains its installation. */
function writeConditional(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Conditional<Use>,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Return the decisive left answer directly. Evaluate the right use and its ends only on the other edge. If the right entry is unreachable, leave the observed left value directly. The branch matching decisive uses the saved left and its installation. Only the opposite branch observes the right. Use installs by truth of the left, including a proved single branch. */
function writeShortCircuit(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Use Coalesce only for an unchanged present set. Observe the left once, reuse its saved place, test native absence, and retain the original union when the destination type is unchanged. Otherwise project its present payload with the selected ownership mode. Run fallback only on absence. Widened arms arrive as explicit Conditional children with Cast. Reserve the supplied result loan backings outside the alternatives after evaluating the first operand. A single live arm needs no extra scope. Consume Coalesce.acquire exactly once on the present arm after the decision, including a statically present left. Use the supplied acquisition before handing off to the result. Leave fallback ownership on its own path. A stored optional is already a stable place. Inspect it through at, then take the owning container on the selected present arm only. Absence leaves that home for its selected cleanup. The presence edge uses installs.yes after acquisition and storage. The fallback uses installs.no. Keep separate installation points for nested operations. */
function writeCoalesce(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Coalesce<Use>,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Stop at a never-valued initializer, spread source or group field after its effects and failed edge, without installing a value or sealing the receiver. Record demand for the fieldwise constructor on this visit. Emit parts in order and seal the receiver only at complete. For a nonempty fixed array whose receiver never has a partially live prefix, build the typed native literal from its selected initializer values in source order. Materialize each result before the next part. Install the complete array once in the receiver, with no default-constructor requirement on the element. Preserve each install event. A receiver that can have a partially live prefix must remain addressable during initialization. FieldGroup.parts gives the homes already filled by splitting the owner. Consume an installed field from its exact saved part and complete its observation once. An unsplit source uses the ordinary expression writer. */
function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Use the closed array extent and zero of its element type. There are no operands, including for nested arrays. */
function writeFill(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Fill): ExpressionId | null {
    design();
}

/** [lld] Evaluate parts in order. Use the selected scalar formatting and append to an independent native String. */
function writeInterpolate(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Interpolate<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Capture in use order. Use the selected environment and Expression.kernel Forward.number for a specialized host helper. Reference its separately selected routine. */
function writeFunctionValue(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: FunctionValue<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Evaluate callee, receiver and inputs in that order. Check each child departure, then prepareCall with the containing Expression. Only success reaches handoff and then invoke, each once. Index Invocation.signature.inputs after the receiver only when Call.receiver is a separate operand and the signature includes that input. For an explicit first argument in Call.inputs the index already includes it. Take the wanted type and access from `formalInput`, for a function and for a called value alike. UnionInput adapts a narrower input to its selected sum carrier. Perform this while writing each operand, before any later operand. When a successful value has a named save, complete the invoke phase after filling it in writeUse. All other calls complete here. A read of a stored sum owner passed to a borrowed formal receives its native read view exactly once. Use the storage type and mode of an operand saved in an owned sum. Lend the saved sum in its native read form. Do not convert its original arm a second time. Pass inline cells through callInput for both receivers and ordinary arguments. Treat a wider whole backing like a saved sum at the call boundary. Only the selected owner needs lending. A read input uses readInput with the delivered type. An already saved read of a narrower sum needs no second loan. */
function writeCall(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] Start the task once. At a background handoff transfer its root and route only admission failure through the selected report entry. */
function writeStart(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Start<Use>): ExpressionId | null {
    design();
}

/** [lld] Take the task once and use the indicated ready or pending edge. When Use.save equals the selected outstanding child, Head.inner is that home. Apply the same observation and handoff and never construct a second task field. Materialize a local before any intervening effects. Resume at delivery without repeating any prefix. */
function writeWait(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    design();
}

/** [lld] Reserve one native destination at the type of this join before writing its alternatives. */
function joinPlace(reading: Reading, frame: mut<Frame>, id: ExpressionRef, arm: Use): ExpressionId | null {
    design();
}

/** [lld] A native join destination and the expression that supplies its checked type. An absent destination accepts only an effect. */
class Join {
    readonly target: ExpressionId | null;
    readonly expression: ExpressionRef;
    constructor(target: ExpressionId | null, expression: ExpressionRef) {
        design();
    }
}

/** [lld] Store the chosen value, complete its supplied handoff and then commit the matching optional installation. A stopped arm performs none of these. */
function branchValue(reading: Reading, frame: mut<Frame>, join: Join, use: Use, installation: Point | null): Block {
    design();
}

/** [lld] Read a complete fixed array in source order when no partial receiver can be observed. Only direct initializers qualify. Use the delivered type of each element, including the type of a selected owned union save, for insertion. The result of the native literal is installed in the same receiver as other aggregate constructions. */
function arrayLiteral(reading: Reading, frame: mut<Frame>, node: Construct<Use>, type: TypeId): ExpressionId | null {
    design();
}
