import type { Frame, StoredResult } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { ExpressionRef, Point, BindingRef } from "@core/bodies/structure";
import { design } from "../../../design.js";
import type { Use, Suspension } from "@program/targets/control/events";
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
    FieldGroup,
    Initializer,
} from "@core/bodies/expressions";
import type { Forward, Invocation } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";

// Select the representation of a field using its owner and position on both projection and initialization.
/** [lld] Read body.expression once at this position. Return the native expression index, retaining addressability. Dispatch using its kind, passing kernel to the relevant forms. Record the shared open origin before any hold or completion. Bind a writable checked element before acquisition or a later operand, except for an immediate ref return without acquisition. For a conditional operation, keep its result before a nonempty normal join. The arm writer has already made the predicate decision. Preserve by reference when required. */
export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, writable: boolean): uint32 {
    design();
}

/** [lld] Visit the child once at observe. Respect access, activation, last and support. Store the required value or place into save before another child can affect it. Scope resultHome to an owned call with a selected save. Restore the outer destination immediately after generating this expression. */
export function writeUse(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] The place of a use without a demand for a CLR location. A store assigns the whole value, so a property serves it as well as a field (HLD 10 §2). `writable` and `stored` have the meaning of the other uses. */
export function writeTarget(
    frame: mut<Frame>,
    source: Source,
    use: Use,
    writable: boolean,
    stored: StoredResult | null,
): uint32 {
    design();
}

/** [lld] Preserve the closed type, source spelling where applicable, exact integer and floating bits and absence. For a literal absence emit the installation prefix directly without saving the inert payload. Finish Literal.install when a constant is materialized. A direct constant has no installation. */
export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    design();
}

/** [lld] Evaluate base and selector once. Project the actual field, shared member, active arm, saved element or dereferenced loan. Keep the bounds event at its original position. A checked direct list or slice ref uses At only if neither measuring the length nor failing requires separate work there. A saved path consumes a previously checked place. Apply Projection.acquire once after selection succeeds, separate from base and selector acquisition. Preserve the physical loan of the base through a ThroughLoan projection. The consuming use chooses between forwarding that descriptor and accessing its Value. This keeps a retained field from becoming a loan of a loan. For an Element, handle the failure at its bounds even for an acknowledged or proven access where the CLR writer emits no bounds branch. Do not measure the receiver when the projected policy omits the check. A record spread may project a field into a wider union. Apply that conversion from the declared field type to the selected expression type before saving the projection. Keep a stored field descriptor until the selected dereference. */
export function writeProjection(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Projection<Use>,
    writable: boolean,
): uint32 {
    design();
}

/** [lld] Apply the selected discriminant after evaluating its operand, even for a statically known result. Finish the selected value.handoff before the discriminant, keeping the evaluated operand through residual work. */
export function writeTypeTest(frame: mut<Frame>, source: Source, id: ExpressionRef, node: TypeTest<Use>): uint32 {
    design();
}

/** [lld] Use the numeric policy, interface delivery or flow refinement. Protect a failing numeric conversion at the operand handoff. Complete that handoff once through finishValue for every cast, preserving the converted value across its cleanup even for an unchanged representation. */
export function writeCast(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Cast<Use>): uint32 {
    design();
}

/** [lld] Write the width-specific operator and its checks in operand order. Preserve separate rounding. Protect the computed value at Scalar.compute and finish its successful completion there, also for specialized operators. */
export function writeScalar(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Scalar<Use>): uint32 {
    design();
}

/** [lld] Apply the selected unary operation in its closed domain. */
export function writeNegate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Negate<Use>): uint32 {
    design();
}

/** [lld] Use the specified relation and subject, including ordinal text and place identity without boxing. */
export function writeCompare(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Compare<Use>): uint32 {
    design();
}

/** [lld] Emit effects in order inside this child and return its result. Propagate a nonreturning effect as the entire native expression. It cannot feed the following result. */
export function writePrefix(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Prefix<Use>): uint32 {
    design();
}

/** [lld] Keep each arm local. Choose a C# conditional or an assigned local when a branch has statements. For a stored borrow select the two stable descriptors by value. For an ordinary loan of two places use a ref conditional, including readonly places. Two whole union locations of the selected layout keep their references even when the result initializes a local. A converted arm cannot supply a reference to the destination layout. When the arms contain statements, return each place by reference inside its own arm for a direct ref return. For a later local read, assign a scoped Ref<T> with a ref readonly field in each arm and use its field. Keep both forms subject to C# escape checking. Owned arms and non-addressable operands remain values. Use the selected descriptor type for a materialized result. A Conditional whose selected type is void is an if statement. Read that type directly. Emit and discard each operation inside its own arm. Mark the conditional performed. A background start already emitted by writeStart is never evaluated a second time. Use only the selected ArmInstalls point after preparing the corresponding result, including a single reachable alternative. The test rejoins after a normally completed arm. An arm with an unreachable observation cannot produce an assigned value even when its outer type is inhabited. Emit its stopping operation with no result or installation. If both stop, keep both branches terminal. */
export function writeConditional(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Conditional<Use>,
    writable: boolean,
): uint32 {
    design();
}

/** [lld] Place the right operand behind the supplied decision, including its prefixes and cleanup. When the conditional right arm cannot return, emit its work inside the selected branch and use the left value as the only continuing result. The left predicate selects installs.yes on true and installs.no on false. Skip the right on the decisive answer. Keep each installation under its own branch. */
export function writeShortCircuit(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: ShortCircuit<Use>,
): uint32 {
    design();
}

/** [lld] Test the actual absence tag. Use native coalescing only when the result and payload agree. */
export function writeCoalesce(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Coalesce<Use>): uint32 {
    design();
}

/** [lld] Build one receiver. For a plain joint literal account for all selected installs natively. Capture each later operand prefix before choosing a single expression or incremental installation. Visit individual, grouped and range contributions once and publish on complete. If a temporary with a release supplies a selected place, materialize its own Construct.receiver for both the projection and subsequent cleanup. An identity type always uses its allocated receiver, including for zero fields. A nonreturning initializer or spread source ends the sequence before the impossible install. Include a part that cannot reach its observation in the incremental case, so previously reached effects occur before the stopping operand. */
export function writeConstruct(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    design();
}

/** [lld] Evaluate parts once with the requested numeric formatting and invariant text conversion. An unobservable part stops the interpolation. Preserve prior effects and return the stopping operation so that the enclosing expression cannot construct text or write the destination. */
export function writeInterpolate(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    design();
}

/** [lld] Visit captures in order and use the selected host binding, including Forward. Reference the separately scheduled routine. Apply Complete after the capture values have been prepared. Preserve the environment before any cleanup with work. Finish FunctionValue.complete at creation including a function with zero captures. Read the named point directly. */
export function writeFunctionValue(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    design();
}

/** [lld] Visit callee, receiver and inputs in order. Fold eligible saved conversions only once all argument and handoff statements are known. Preserve each child failure, then handoff and invoke with the supplied kernel choice. Protect a narrower owned result in its selected type before widening on success. A stopping input cancels all later arguments and the call itself. Evaluate each reached input exactly once and preserve the prefix before the one that stops. */
export function writeCall(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Call<Use, Invocation>): uint32 {
    design();
}

/** [lld] Start once. For a background statement report an admission fault after cleanup through driver.report with the task flag. */
export function writeStart(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Start<Use>): uint32 {
    design();
}

/** [lld] Acquire the operand, consume inline where required or emit the specified await and its ready, pending and resume points. */
export function writeWait(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Wait<Use, Suspension>): uint32 {
    design();
}

/** [lld] Apply the destination layout after observation. Use the actual saved union as the source if the save already performed that conversion. No new language conversion is selected here. When this operand never reaches its observation there is no conversion or union injection. An owned result consumes the value of a borrowed union through its typed Read operation before any widening. */
export function writeInto(frame: mut<Frame>, source: Source, use: Use, target: TypeId): uint32 {
    design();
}

/** [lld] Evaluate the argument at its source position and use the selected parameter representation. A lent sum supplied to a single member delivers that member. For a known callable selected as a direct lexical function, read the actual selected formal just as for an instance. Pass a stored address if the closure body requires one. Indirect function values keep the ordinary delegate ABI. Resolve the selected formal before deciding whether an owned argument can go straight to the parameter. A constant or owned temporary for a retained read goes into fresh storage. Use writeInto for a nullable read passed by value so that the saved binding supplies the conversion source, including for absence. Match the selected formal storage. Pass an exact whole union through its checked read, or as a typed location for retention. Keep the operand selected by shared and preserve its saves, order and accesses. */
export function writeArgument(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, index: uint32): uint32 {
    design();
}

/** [lld] Preserve the selected containing address through nested field and element projections. Handle observation and save once. Preserve the managed descriptor for a stored argument. For ordinary use project its referent at the selected dereference. For an Observe with its own failure signal, evaluate the operand through protectedValue before saving the result. A native division can fail after a sibling has already moved. When the selected observation cannot be reached, return the operation untouched to the enclosing edge. It produces no value to save, convert or move. Scope the request for a storable descriptor to this expression. A nested operand supplies its own requirement. Use the operand’s exact decision point when the consuming operation supplies the predicate. Never record adjacent phases. Finish Use.convert at the implicit conversion of this operand before the next child and independently of the later handoff. Keep an installation even if the conversion folded to a write. When samePoint identifies Use.observe with Call.invoke, the invocation owns the successful completion. Its result home is the supplied save. Reuse that initialized home, suppress the second completion and avoid a discarded read after its end. A failing invocation never installs a result. Keep the descriptor for a save that supplies a retained loan, independently of whether the enclosing operation needs a descriptor. Call finishObservation after restoring the outer result context. */
function writeReceiver(
    frame: mut<Frame>,
    source: Source,
    use: Use,
    writable: boolean,
    stored: StoredResult | null,
): uint32 {
    design();
}

/** [lld] Evaluate a loan once. Forward its typed descriptor or capture its selected managed backing. A newly produced call value with no selected place and an owned result can initialize its own cell. Never return a byref to a temporary expression. A copied input gets a snapshot of its actual value even when shared names a synthetic wholeBacking. Reuse an existing descriptor, including through a projected borrowed field. A plain ref local is never closed over. A location getter needs an actual retained projection. Captured bindings, stored loan fields, an escaping aggregate loan and activation storage select retention. Forward a prepared descriptor, whole cell or specialized index directly. Keep ordinary in and ref calls free of delegates. An immutable scalar already passed by value has no caller address. Give that value a stable snapshot if a nested call needs a retained read. Never return a reference to a value parameter from a getter. Pass the evaluated location to storedLocation. */
export function writeStoredLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Consult the selected method's receiver binding before evaluating the actual. Pass a managed location only for storedInput. Dispatch and external receivers follow their own contracts. */
function callReceiver(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, use: Use): uint32 {
    design();
}

/** [lld] Build separate prefixes for a decisive left and the evaluated right. A branch that stops has no installation. Retain a native short circuit when both prefixes are empty. */
function lazy(frame: mut<Frame>, source: Source, left: uint32, node: ShortCircuit<Use>): uint32 {
    design();
}

/** [lld] Write one reachable result in its required loan or value form. Finish its installation only once it is produced. A null target requests the enclosing stored form, either a whole location or the common arm view. Preserve the address. Otherwise convert to the specified type before the installation, even for an arm without a result slot. */
function armResult(frame: mut<Frame>, source: Source, use: Use, point: Point | null, target: TypeId | null): uint32 {
    design();
}

/** [lld] Use the spread source in its saved home or bind it once if it is still an expression. Bind every FieldGroup.parts output in layout order, including overwritten fields with their own end. Use fields alone for installation order. Unpack each part once, including overwritten fields. A surviving use saved in one of those very parts observes that home once, with no repeated projection or declaration. Apply the selected observation and installation in order. An unpacked field supplies the projection from the part already read. Account for the native base and selection at that load. For an ordinary spread field use initialValue, including widening into an optional field. Deliver a projected field in the representation of its destination, including a non-null source entering an optional field. Stage the group before evaluating any remaining right sides. For each supplied field use groupValue first and enter initialValue only when needed. */
export function installGroup(
    frame: mut<Frame>,
    source: Source,
    group: FieldGroup<Use>,
    receiver: BindingRef,
    value: uint32,
): void {
    design();
}

/** [lld] Write the selected field or element into its declared native representation before installation. Preserve the actual location of a borrowed field. Use writeInto for a field without an address or descriptor, including when a save converted its initializer. */
export function initialValue(frame: mut<Frame>, source: Source, item: Initializer<Use>, receiver: BindingRef): uint32 {
    design();
}

/** [lld] Read the selected nonempty payload once and keep the fallback conditional. Run node.acquire once on the present path after observing the left and before delivery. The present alternatives already agree with the result. Keep the same representation or project the non-null arm or subset. Only explicit Cast nodes change the alternatives. With expression-only alternatives emit ?: directly. Only alternatives with statement prefixes need a result home and separate assignments. If the fallback type is never, evaluate it only in the absent arm, finishNever there and continue with the present value. A void call never supplies a C# operand. Keep UnionLoan for a choice of read descriptors of the same tagged type. Materialize an owned union only at a value read. Preserve the native left type when saving for the presence test. Finish installs.yes after acquiring the present payload, installs.no after preparing a returning fallback. Retain the result by reference for a writable place. Complete the decision at normal rejoin. When returning an owned union convert a present UnionLoan through the matching concrete Read, just as for the fallback. Do not bind a loan directly to a concrete result. When the result remains a union and both operands are read loans, keep both descriptor arms as UnionLoan. Read the selected payload only at its eventual use. A callable in a borrowed union cannot be copied into a new owned union. When the use discards the result and the fallback never returns, keep the test and the two required completions. A void result has no payload field to extract from the present arm. */
export function coalesce(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    design();
}

/** [lld] Select the live left payload or the lazily evaluated fallback as one CLR location. Keep the fallback prefix and the present acquisition in opposite branches before selecting the ref. Apply the same terminal fallback rule before taking the managed reference to the surviving arm. Finish installs.yes after acquiring the present payload, installs.no after preparing a returning fallback. Retain the result by reference for a writable place. Complete the decision at normal rejoin. */
function coalescePlace(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    design();
}

/** [lld] Supply the descriptor for a union that can be lent as a payload. Read the original once with its stored place, preserving all selector and completion events. An exact whole union already uses ordinary reference handling. */
export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Evaluate captures in order in the representation of the selected nested binding. Bind an ordinary local function, constrained struct or shared managed environment as required by storage and escape. Only a bare slot can pass by slot number. A projected, lent, tagged, taken or materialized reference needs the value of that expression in the capture, including its UnionLoan tag. Use captureHome for each evaluated capture. */
export function environment(
    frame: mut<Frame>,
    source: Source,
    node: FunctionValue<Use>,
    forward: Forward | null,
): uint32 {
    design();
}
