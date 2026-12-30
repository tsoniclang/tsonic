import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionRef, Point } from "@core/bodies/structure";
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
import type { Use, Suspension } from "@program/targets/control/events";
import type { Forward, Invocation, Submissions } from "@program/targets/control/bodies";

/** [lld] Read body.expression once at this position. Return the native expression index, retaining addressability. Dispatch using its kind, passing kernel to the relevant forms. For a conditional operation, keep its result before a nonempty normal join. The arm writer has already made the predicate decision. Preserve by reference when required. */
export function writeExpression(frame: mut<Frame>, source: Source, id: ExpressionRef, writable: boolean): uint32 {
    design();
}

/** [lld] Visit the child once at observe. Respect access, activation, last and support. Store the required value or place into save before another child can affect it. Scope resultHome to an owned call with a selected save. Restore the outer destination immediately after generating this expression. */
export function writeUse(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Preserve the closed type, source spelling where applicable, exact integer and floating bits and absence. Finish Literal.install when a constant is materialized. A direct constant has no installation. */
export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    design();
}

/** [lld] Select the declared home or a module constant. Consume Read.acquire at the read if present. The parent still owns observation and handoff. */
export function writeRead(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Read): uint32 {
    design();
}

/** [lld] Evaluate base and selector once. Project the actual field, shared member, active arm, saved element or dereferenced loan. Apply Projection.acquire once after selection succeeds, separate from base and selector acquisition. Preserve the physical loan of the base through a ThroughLoan projection. The consuming use chooses between forwarding that descriptor and accessing its Value. This keeps a retained field from becoming a loan of a loan. For an Element, handle the failure at its bounds even for an acknowledged or proven access where the CLR writer emits no bounds branch. Do not measure the receiver when the projected policy omits the check. A record spread may project a field into a wider union. Apply that conversion from the declared field type to the selected expression type before saving the projection. Keep a stored field descriptor until the selected dereference. */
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

/** [lld] Use the numeric policy or selected delivery, preserving its exact failure site and result ownership. Use the operand handoff for an explicit numeric conversion. Preserve both its failure and its successful completion at the conversion itself. Use the operand handoff as the explicit conversion point. */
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

/** [lld] Keep each arm local. Choose a C# conditional or an assigned local when a branch has statements. For a stored borrow select the two stable descriptors by value. For an ordinary loan of two places use a ref conditional, including readonly places. Owned arms and non-addressable operands remain values. Use the selected descriptor type for a materialized result. A Conditional whose selected type is void is an if statement. Read that type directly. Emit and discard each operation inside its own arm. Mark the conditional performed. A background start already emitted by writeStart is never evaluated a second time. Use only the selected ArmInstalls point after preparing the corresponding result, including a single reachable alternative. The test rejoins after a normally completed arm. An arm with an unreachable observation cannot produce an assigned value even when its outer type is inhabited. Emit its stopping operation with no result or installation. If both stop, keep both branches terminal. */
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

/** [lld] Build one receiver. Visit individual, grouped and range contributions once and publish on complete. If a temporary with a release supplies a selected place, materialize its own Construct.receiver for both the projection and subsequent cleanup. An identity type always uses its allocated receiver, including for zero fields. A nonreturning initializer or spread source ends the sequence before the impossible install. Include a part that cannot reach its observation in the incremental case, so previously reached effects occur before the stopping operand. */
export function writeConstruct(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    design();
}

/** [lld] Use the closed extent and zero. Allocate independent mutable rows without evaluating any synthetic operand. */
export function writeFill(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Fill): uint32 {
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

/** [lld] Visit callee, receiver and inputs in order. Preserve each child failure, then handoff and invoke with the supplied kernel choice. A stopping input cancels all later arguments and the call itself. Evaluate each reached input exactly once and preserve the prefix before the one that stops. */
export function writeCall(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    kernel: Forward | Submissions | null,
): uint32 {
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

/** [lld] Evaluate the argument at its source position and use the selected parameter representation. For a known callable selected as a direct lexical function, read the actual selected formal just as for an instance. Pass a stored address if the closure body requires one. Indirect function values keep the ordinary delegate ABI. Resolve the selected formal before deciding whether an owned argument can go straight to the parameter. A constant or owned temporary for a retained read goes into fresh storage. An ordinary value argument still takes its destination conversion. */
export function writeArgument(frame: mut<Frame>, source: Source, node: Call<Use, Invocation>, index: uint32): uint32 {
    design();
}

/** [lld] Preserve the selected containing address through nested field and element projections. Handle observation and save once. Preserve the managed descriptor for a stored argument. For ordinary use project its referent at the selected dereference. For an Observe with its own failure signal, evaluate the operand through protectedValue before saving the result. A native division can fail after a sibling has already moved. When the selected observation cannot be reached, return the operation untouched to the enclosing edge. It produces no value to save, convert or move. Scope the request for a storable descriptor to this expression. A nested operand supplies its own requirement. Use the operand’s exact decision point when the consuming operation supplies the predicate. Never record adjacent phases. Finish Use.convert at the implicit conversion of this operand before the next child and independently of the later handoff. Keep an installation even if the conversion folded to a write. When samePoint identifies Use.observe with Call.invoke, the invocation owns the successful completion. Its result home is the supplied save. Reuse that initialized home, suppress the second completion and avoid a discarded read after its end. A failing invocation never installs a result. Keep the descriptor for a save that supplies a retained loan, independently of whether the enclosing operation needs a descriptor. */
function writeReceiver(frame: mut<Frame>, source: Source, use: Use, writable: boolean, stored: boolean): uint32 {
    design();
}

/** [lld] Evaluate a loan once. Forward its typed descriptor or capture its selected managed backing. A newly produced call value with no selected place and an owned result can initialize its own cell. Never return a byref to a temporary expression. A copied input gets a snapshot of its actual value even when shared names a synthetic wholeBacking. Reuse an existing descriptor, including through a projected borrowed field. A plain ref local is never closed over. A location getter needs an actual retained projection. Captured bindings, stored loan fields, an escaping aggregate loan and activation storage select retention. Forward a prepared descriptor, whole cell or specialized index directly. Keep ordinary in and ref calls free of delegates. An immutable scalar already passed by value has no caller address. Give that value a stable snapshot if a nested call needs a retained read. Never return a reference to a value parameter from a getter. */
export function writeStoredLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Give an owned local used as a long-lived address one stable managed home. Reuse a prior one. Parameters and caller loans keep their existing representation. An owned parameter can also require a stable local. Method and activation signatures keep the original name. The first executable block initializes its cell exactly once. */
export function stableHome(frame: mut<Frame>, slot: uint32): void {
    design();
}

/** [lld] Complete a never-typed use for C# control flow after its required evaluation. No language failure or result is created. */
export function finishNever(frame: mut<Frame>, value: uint32): void {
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

/** [lld] Write one reachable result in its required loan or value form. Finish its installation only once it is produced. A null target requests the stored address. Otherwise convert to the specified type before the installation, even for an arm without a result slot. */
function armResult(frame: mut<Frame>, source: Source, use: Use, point: Point | null, target: TypeId | null): uint32 {
    design();
}
