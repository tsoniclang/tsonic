/** [lld] Apply the return projection also to a present coalescing branch. Do not change either branch evaluation or its cleanup. */
/** [lld] Use the native form of the selected result for conditional and coalescing reads. Extract a present borrowed optional through the common arm projection and convert a text span to an owner only for a selected copy. */
/** [lld] Use the original type of each construction expression for all forms of list construction, including a prefix before a spread. The receiver supplies the type only if there is no expression template. */
/** [lld] Pass the consumer's demand into observation before constructing a stable loan. Evaluate once and retain the original operand order. */
/** [lld] Evaluate a read cast and the immediate rewrap for a call as one conversion through the verified subset. Order previous operands before preparation of the delivered argument. A negation consumes its single value once. A cast visits the operand and passes its native value to castValue at the original handoff. */
/** [lld] Preserve pending argument places through later field transfers before assembling the invocation. */
/** [lld] Finish a two-text addition before replacing storage it reads. Move that result into the store. A native append already follows its own checked route. */
/** [lld] Compute whether both input types are text before converting individual interpolation parts. */
/** [lld] Observe the native failure count across each actual. Complete a fallible owned result before taking earlier guarded owners out of their homes. Flush pending earlier observations before the staged result and transfer all the prepared values at handoff. */
import type { BindingRef } from "@core/bodies/structure";
/** [lld] Pass a declaration’s evaluated operand to the initial loan decision before ordinary delivery. A null initial value here denotes the reference already bound. Evaluate a directly delivered empty list once and complete its installation. */
/** [lld] Use the selected receiver binding for the element type of a constructed generic list. */
/** [lld]
 * Keep a prepared array element in its live temporary. Consume it only in the array literal.
 * Use a scalar or owned text choice only when both branch blocks contain exactly the result assignment and there is no suspension.
 * Owns: Typed expression recursion and the consumption of each operand at its use.
 * A call reading an original place evaluates before later changes. Reuse the result name of a protected call.
 * Evaluate the leading list group in order before creating its receiver. Transfer the group at its single shared installation point.
 * Excludes: Inferring effect order, rights or backing. A function value never enters the referenced body.
 */

import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import {
    FunctionValue,
    Projection,
    TypeTest,
    Scalar,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Interpolate,
    Call,
    Start,
    Wait,
} from "@core/bodies/expressions";
import type { ExpressionRef, Point } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use, Suspension } from "@program/targets/control/events";
import type { Join } from "./joins.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { join } from "../values/text.js";
import type { Block } from "../../tree/block.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] Visit this child at its source position. A Lend with an owned Use.save fills that backing before observing the loan. Use the saved place directly and never move the backing into the borrower. Apply observe, save, selectors, support, activation, decision and handoff as given. When a collection receiver is itself the selected save, the constructed home already exists. Pass that home to the consumer once. Carry an owned saved argument by move at handoff. A SelectOnly use of a saved result or a constructed receiver selects its home even if the home holds an owned value. Only a consuming use may move it. A void or stopped child has no native value. A stored loan or loan-returning call supplies its exposed place. Preserve the address of a selected loan field for installation. Observe an optional arm through value() on a read. A moving use takes the initialized arm once through take(). The projection delivers the owned result and observe must not take it again. Save a successful call result before its invoke cleanup can name the saved binding. Preserve the point order of invocation, observation and handoff. A wait with a driver-owned home completes invocation directly. For a copied observation lent through a saved read, install the selected wholeBacking owner first. Borrow only that saved place. An owned operand with a read destination must likewise supply addressable storage. A selected save can be a wider owner than the operand. Convert to its actual declared union at the saving site, before a loan is taken. Use a named whole backing for a copied or moved value passed as a loan even with no separate saved operand. Preserve its lifetime through the last access. */
export function initialValue(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    use: Use,
    source: ExpressionId,
): ExpressionId | null {
    design();
}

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

/** [lld] Evaluate and observe one operand. At a presence test leave the saved value in its selected home until the present arm takes it. For ordinary delivery transfer a consuming saved operand to its consumer. Never defer the observation itself. Use the stored type for the transfer after a save. Even a null or scalar arm may now be inside a noncopyable owner. Read Literal.install and FunctionValue.complete once the native value is available. Preserve the handoff of a cast, Scalar.compute, and the separate Use.convert before its consumer. A point shared with observation is completed once. A discarded call result can have one point for both Call.invoke and Use.observe (135). Bind its result before the completion. Compare the supplied points with samePoint and complete that shared point once at observation. Distinct invocation and observation points remain ordered. For list.pop() the removed owner must end once before the next statement. */
function receiveUse(reading: Reading, frame: mut<Frame>, use: Use, demand: uint32): ExpressionId | null {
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

/** [lld] Preserve native operand order. Remember the statement boundary before a later operand. If preparation emitted statements, retain pending preceding evaluations there via earlier and beforeParts, including interpolation, capture and eager binary operands. A leading list group already installs each unsaved computed element into a home before the next. */
/** [lld] Read the operand once and test the selected closed alternatives against its native tag. Test a saved operand through its home. The test cannot transfer the saved owner before the selected branch reads it. Complete the supplied operand handoff after testing the tag. If the handoff emits statements, materialize the truth value before them so no expression uses an owner after that cleanup. The decision belongs to the consumer. */
function writeTypeTest(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: TypeTest<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Visit left before the optional right. Preserve Use.save for the left value before a conflicting right evaluation. Shared owns the conflict decision. Render the closed numeric operation with its policy and original failure site. Read Scalar.compute directly for unary and binary operations. Complete it after the checked or plain operation. */
function writeScalar(reading: Reading, frame: mut<Frame>, id: ExpressionRef, node: Scalar<Use>): ExpressionId | null {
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

/** [lld] When only a right assignment remains, form a lazy native conjunction or disjunction and evaluate it before any following ends. Retain an explicit result through a wait or any other branch work. Return the decisive left answer directly. Evaluate the right use and its ends only on the other edge. If the right entry is unreachable, leave the observed left value directly. The branch matching decisive uses the saved left and its installation. Only the opposite branch observes the right. Use installs by truth of the left, including a proved single branch. */
function writeShortCircuit(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): ExpressionId | null {
    design();
}

/** [lld] Use Coalesce only for an unchanged present set. Observe the left once, reuse its saved place, use the common representation-aware presence test for the actual loan or owner, and retain the original union when the destination type is unchanged. Take a fresh owned result intact when its destination is the same optional. For an owned join that cannot take the present container, copy it through copiedRead, respecting its loan representation. Otherwise project its present payload with the selected ownership mode. Run fallback only on absence. Widened arms arrive as explicit Conditional children with Cast. Reserve the supplied result loan backings outside the alternatives after evaluating the first operand. A single live arm needs no extra scope. Consume Coalesce.acquire exactly once on the present arm after the decision, including a statically present left. Use the supplied acquisition before handing off to the result. Leave fallback ownership on its own path. A stored optional is already a stable place. Inspect it through at, then take the owning container on the selected present arm only. Absence leaves that home for its selected cleanup. The presence edge uses installs.yes after acquisition and storage. The fallback uses installs.no. Keep separate installation points for nested operations. */
function writeCoalesce(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Coalesce<Use>,
    use: Use | null,
): ExpressionId | null {
    design();
}

/** [lld] The first part is the content that grows, so it is not copied. Where the place holds a union, the content is one arm of it. Complete the phases of the part. */
export function growFrom(reading: Reading, frame: mut<Frame>, id: ExpressionRef, first: Use): void {
    design();
}

/** [lld] Evaluate parts in order. Use the selected scalar formatting. The constructor of String reads the parts of an independent text, a granted text writes them behind its content in the forms of growth.ts. */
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

/** [lld] Evaluate callee, receiver and inputs in that order. Check each child departure, then prepareCall with the containing Expression. Only success reaches handoff and then invoke, each once. Index Invocation.signature.inputs after the receiver only when Call.receiver is a separate operand and the signature includes that input. For an explicit first argument in Call.inputs the index already includes it. Take the wanted type and access from `formalInput`, for a function and for a called value alike. UnionInput adapts a narrower input to its selected sum carrier. Perform this while writing each operand, before any later operand. When a successful value has a named save, complete the invoke phase after filling it in writeUse. All other calls complete here. Materialize the result only ahead of actual intervening work. Reading a place by itself requires no local. A read of a stored sum owner passed to a borrowed formal receives its native read view exactly once. Use the storage type and mode of an operand saved in an owned sum. Lend the saved sum in its native read form. Do not convert its original arm a second time. Pass inline cells through callInput for both receivers and ordinary arguments. Treat a wider whole backing like a saved sum at the call boundary. Only the selected owner needs lending. A read input uses readInput with the delivered type. An already saved read of a narrower sum needs no second loan. */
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

/** [lld] Take the task once and use the indicated ready or pending edge. Use Head.inner directly only when Use.save equals the selected outstanding child and neither observation nor handoff crosses cleanup. Otherwise use the ordinary saved operand. Its failure edge and the successful attach consume the same home. Resume at delivery without repeating any prefix. */
function writeWait(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Wait<Use, Suspension>,
): ExpressionId | null {
    design();
}

/** [lld] Store the chosen value, complete its supplied handoff and then commit the matching optional installation. A stopped arm performs none of these. */
function branchValue(reading: Reading, frame: mut<Frame>, join: Join, use: Use, installation: Point | null): Block {
    design();
}

/** [lld] Write the value of a list, an array or a record. A part that never has a value stops the construction after its effects and its failed edge, without an installation and without sealing the receiver. A nonempty fixed array whose receiver never has a partially live prefix is one native literal of its evaluated elements, with no default value of the element. A receiver that can have such a prefix stays addressable during the construction. Each part is installed at its selected position and phase, and its duty is published only when the field has been acquired. A saved element of a union is packaged once, from its delivered type. A list that may extend the place of its store takes the forms of growth.ts.
 *
 * A single spread uses the native extending operation: List.extend for the view of a whole list, appendcopied for other read views, appendarray or appendlist for consumed owners. Event.giveTo alone never grants a move.
 *
 * A field group binds its spread value before its initializers are visited in order. An owned source is taken apart by `ownedParts` and `leaveParts`. An installed part is read from its saved binding, never taken twice from the original object. */
export function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    design();
}
