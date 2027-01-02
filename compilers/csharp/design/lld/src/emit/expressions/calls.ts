import { save } from "./places.js";
import { mode } from "../frame/bindings.js";
import { Invoke } from "../../tree/expression.js";
import { type Target } from "@program/targets/control/bodies";
import { MeasuredLength } from "@program/targets/control/events";
import { Type } from "../../tree/type.js";
import { design } from "../../design.js";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Call, type Coalesce, type Start } from "@core/bodies/expressions";
import { type Use, type Event, Suspension } from "@program/targets/control/events";
import { type Invocation, type SelectedBody } from "@program/targets/control/bodies";
import { type ElementUse } from "../values/array.js";
import { Syntax } from "../../tree/expression.js";
import { BindingRef, type ExpressionRef, type Point } from "@core/bodies/structure";

/** [lld] Use the prepared callee, receiver and inputs. Apply the shared transfer point once after all children succeed. Select each formal callback from its suppliers and distinct call and end executor needs. For Call.bounds use the already evaluated list and position of the insertion. Read the bound policy and the selected measurement. Check the inclusive end position before transfer and leave all preparations with the caller on failure. Omit the comparison for proven or disabled test-only checks. */
export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: mut<uint32[]>): void {
    design();
}

/** [lld] Read the kernel and destination from the expression at id. Invoke in the selected result type. A nullable result returned by value needs no temporary reference on either the direct or protected path. On success widen a narrower owned result before storing it. Use needsExecutorExternal at a generated external adapter call. Resolve the selected scopedWorker instance to its body number at the call site. For runtime and other calls take requiresExecutor from the invocation. Only a directCallOnly binding reserved as a lexical function captures it instead of passing it. Emit the chosen direct, interface, callable, provider or machine call. Distinguish a bound host number, use the actual signature, require readonly members for struct loans or a static in helper, retain ref for writes and keep invocation failure separate. For a read union result use the same UnionLoan as the callee before creating a protected or saved home. Protect only the invocation itself. On success finishValue executes the projected invoke completion before the parent observation. A UnionLoan return is a descriptor passed by value, including when a local fault handler requires a temporary. Never bind a ref to its call expression. An interior-mutable formal takes ref even when lending its argument requires no separate backing. For a stored generic argument lent by the native receiver, use storedArgument and the existing result storage demand. Pass the handle by value. Keep the ref through protection and completion for a confined call. For a stored result project the handle through the same adapter. Other external results use the native result representation. Preserve an address result when storing the loan and select its Value for a direct use after successful completion. Use the same return convention as the selected function. A kept loan is a descriptor value during protection and completion. Return it whole to a saved or retained consumer and project Value for a plain read. Take the direct selected Signature.result by host body number, or Callable.result or DispatchSlot.result for an indirect invocation. Use selectedResult for the carrier. A normal CLR byref remains a place at its consumer. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    id: ExpressionRef,
): uint32 {
    design();
}

export function memberCall(method: string, values: uint32[]): Syntax {
    design();
}

/** [lld] At every invoke event follow replacement, independently of invocation.fails. Supply ContentCall for an effective range end. Respect the direct failed entry separately. Only a nonempty unprotected cleanup needs a local catch and bare rethrow. Evaluate the result inside that protection, after handoff. Emit the supplied range replacement in its active group. Keep the prepared operation single and separate the direct failure path from a removed item’s end failure. Record signalReplacement at its own group, independently of signalFailed, including a range with no residual work. Use the same operation boundary for a failing Observe, a pending wait and a request. Only the selected event may protect that evaluation. Leave earlier operands and successful handoff outside its catch. For a native await attach closePaused at the same operation. Use one protected evaluation even with both handlers. An empty failed block requires no Fault catch. A suspension names its own event and supplies the single outstanding child in each context. Ordinary operations have no such child. Record native propagation and impossible failures at the call or suspension. Explicit local work remains with the fault handler. */
/** [lld] Offer the exact private result of the protected value assignment to the next native declaration. Ref calls, suspensions and void calls make no offer. */
/** [lld] Give a protected reference result a typed temporary reservation before binding the returned reference. */
export function protectedValue(
    frame: mut<Frame>,
    source: Source,
    operation: Event | Suspension,
    call: uint32,
    reference: string,
): uint32 {
    design();
}

/** [lld] After evaluating the operand, restore the caller's destination. Use the selected observation, address and save, finish a distinct completion exactly once and apply any conversion. Use Use.discarded to suppress a second evaluation of a saved result. Only the observation point decides whether its completion is already handled by invoke. */
/** [lld] After restoring the enclosing storage demand, leave a retained projection rooted at the original place. A direct, unsaved read of a narrowed arm can share a typed address at its first read. A converted storage arm or scalar descriptor yields a value. Keep its narrowed local by value. Require the same selected statement decision, outcome, subject and arm as the dominating local. Keep stored loans, transfers, expression-only branches and effects in their own extents. */
export function finishObservation(frame: mut<Frame>, source: Source, use: Use, value: uint32, stored: boolean): uint32 {
    design();
}

export function inputOf(body: SelectedBody, listed: boolean, index: uint32): BindingRef {
    design();
}

export function madeForPlace(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): boolean {
    design();
}

export function changingPlace(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

export function settleEarlier(frame: mut<Frame>, values: mut<uint32[]>): void {
    design();
}

/** [lld] Read the selected target number for a direct method or direct-only closure. An indirect call uses its callable convention and has no single formal body. */
export function argumentBody(source: Source, node: Call<Use, Invocation>): uint32 | null {
    design();
}

/** [lld] Without a selected body, use the same callable or interface dispatch key as its signature to decide whether the indexed input carries a stable location. A missing receiver, callee or requirement has no dispatch storage. */
export function dispatchLocation(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    design();
}

/** [lld] Apply the separate bound unless a check is needed and can combine the bounds event and any private measurement with a confined list block, slice, read-only span or mutable span element ref. A list read as a slice uses the same checked ref. Exclude stored selectors and non-runtime layouts. Project cleanup under the active scopes before deciding whether the accessor may throw directly. Return the checked location to writeExpression for direct return or a binding with the selected open type. */
export function checkedElement(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    receiver: uint32,
    use: ElementUse,
): uint32 | null {
    design();
}

/** [lld] Check the evaluated operands at the original fault site only for the selected policy. Preserve the unsigned boundary and inclusion rule. A split with its own possible failure checks through the end. Record a native or impossible failure at the bound itself, even when a proof removes the check. */
export function checkBound(frame: mut<Frame>, source: Source, event: Event, index: uint32, length: uint32): void {
    design();
}

/** [lld] Emit the selected completion after evaluating the operand. Keep a direct expression when the projected path emits no work. Otherwise consume a void call or preserve a single value or reference before running cleanup. Never repeat the call. An owned invocation result with a selected save must be declared before invocation cleanup that names it. Use the caller’s scoped resultHome instead of another temporary. Return the same home to save. A null arm point means no installation. Preserve an actual result before emitting any nonempty work. If the call and its observation share a point, the invocation first binds the result to Frame.resultHome, then runs the completion. A completion with no emitted work leaves materialization to the ordinary save. */
export function finishValue(
    frame: mut<Frame>,
    source: Source,
    at: Point | null,
    value: uint32,
    reference: string,
): uint32 {
    design();
}

export function presentLeft(
    frame: mut<Frame>,
    source: Source,
    node: Coalesce<Use>,
    first: uint32,
    reference: string,
): uint32 {
    design();
}

export function startBackground(frame: mut<Frame>, source: Source, node: Start<Use>, task: uint32): uint32 {
    design();
}

/** [lld] Pass address, view and dispatch receivers as values. A read with no addressable place or a direct value representation needs no byref. Otherwise follow the formal access mode. */
function receiverMode(source: Source, receiver: Use, type: Type, dispatch: boolean): string {
    design();
}

/** [lld] A fused At reads its own live count. For separate checks save the extent of the already evaluated collection in the measured home, after the selected index and before comparison. */
function measured(frame: mut<Frame>, source: Source, length: MeasuredLength, receiver: uint32): uint32 {
    design();
}

/** [lld] Guard the explicit failure block with the selected unsigned comparison. Retain signed conversions, and reuse a uint index as it stands. */
function guardBound(frame: mut<Frame>, index: uint32, length: uint32, inclusive: boolean, fault: uint32): void {
    design();
}

/** [lld] Project all failure groups exactly once under the current scopes. An empty body permits the inline accessor only for a checked element. Otherwise emit the selected work followed by a bounds fault at the original site. */
function boundFailure(frame: mut<Frame>, source: Source, event: Event, element: boolean): uint32 | null {
    design();
}

/** [lld] Check the private measurement for work on completion. The bound must have no replacement, but its failure can have a route already implemented by the enclosing C# handlers. */
function nativeBound(source: Source, event: Event, measurement: boolean): boolean {
    design();
}

/** [lld] For an independent check at a handoff or projection, obey its selected policy and evaluate a measured length only when required. */
function separateBound(frame: mut<Frame>, source: Source, event: Event, receiver: uint32, index: uint32): void {
    design();
}

/** [lld] A directCallOnly binding can have a lexical routine or a moved environment. For a known closure with that binding call the selected routine directly, passing the evaluated Binding when it carries captures. This preserves Invocation.requiresExecutor even when other functions of the same signature need a different executor. Otherwise use the value table with the evaluated callee. */
function bindCallable(
    frame: Frame,
    source: Source,
    call: Call<Use, Invocation>,
    code: mut<Invoke>,
    argument: uint32,
): void {
    design();
}

/** [lld] Apply exact loan groups to direct and indirect results. Only a direct body supplies whole union provenance. */
function invocationResult(source: Source, target: Target, type: Type, method: uint32): Type {
    design();
}
