/** [lld]
 * Owns: The single recursive dispatcher for selected statements.
 * Excludes: Calling a verifier walker or recovering loops from instruction order.
 */

import type { ExpressionId } from "../frame/expression.js";
import type { FinalRoute, ReturnSlot, Frame } from "../frame/frame.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { Block } from "../../tree/block.js";
import type {
    Handler,
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
} from "@core/bodies/statements";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

/** [lld] Read body.statement(id). Omit a statement only when its shared entry is unreachable in every context. For a reachable statement retain its source span and dispatch its closed kind once. Descend only through named statement children and expression uses. Record each test at its own operation with decide. Only shared grants implicit sequencing credit. A skipped form gets no credit. */
export function writeStatement(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    design();
}
/** [lld] Dispatch one reachable form. The caller owns inline sequencing after the native form is written. */
function writeStatementForm(reading: Reading, frame: mut<Frame>, id: StatementRef): void {
    design();
}

/** [lld] Enter the exact scope and emit its children in order. Only the root may transfer an uninterrupted ordered suffix to native finalizers. Open those intervals at Enter before the first child or at the supplied completion of a direct child and close them around fallthrough as well as early exits. Follow fallthrough.left when the scope is exited, otherwise its completed edge. A missing edge has no continuation. When Event.resumesWaiting is true the native finally resumes its pending departure. Apply changes and the indicated cleanup once without reissuing the waiting return or raise. Only a normal root exit completes a suspended step implicitly. On a native void or constructor fallthrough run the selected cleanup and let Mojo return implicitly. The out receiver is already the constructed result. An unchanged native finalizer completion has no extra work. Its explicit suspended counterpart restores its waiting transfer outside the native suite. On a resuming finalizer emit the effective completed entry chain with finishWaiting. Only the actual arrival is implicit in a native finally. If an ordinary nonvoid root has no outgoing fallthrough and the native block ends with an if without an else, close that native syntactic path with unreached. Do not infer exhaustiveness from the number of arms. Account for the actual outgoing signal at the scope exit, including a native return or transferred cleanup. Use finishWaiting for a selected lexical finalizer with grouped completion work even if the scope must first end locals. Leave other lexical sequences in that suite on their own paths. On entry to a step sequence register the lexical block for its source scope before entering any guard. */
function writeSequence(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Sequence): void {
    design();
}

/** [lld] Evaluate the use, keep effects and end a discarded owner at its selected departure. A materialized discard is already evaluated. Its selected cleanup owns consumption of the stored result. */
function writeEvaluate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    design();
}

/** [lld] An initializer that stops, including a stopped result inside a typed prefix, has no binding or acquisition. Bind the delivered initializer once and start the duty at complete. Preserve an uninitialized declaration as a hole. Repack a narrower initializer to the declared sum before saving its owner or view. A selected local declaration in a step can span distinct native guards even if it is dead by the first suspension. Use the same lexical reserve at save for all declarations, including destructured parts. Keep initialization and ownership changes at their selected statement. Only selected fields survive a suspension. In a step, reserve an empty local Keep in the prefix for an uninitialized declaration shared by sibling guards. A guarded local likewise needs an empty container. Do not acquire a value or add a frame field for a hole. If the handoff and declaration name the same point, the declaration completes it once after saving. Distinct points each own their completion. At initialization use deliveredType so a save already holding an owned sum is transferred once. */
function writeDeclare(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    design();
}

/** [lld] Evaluate the subject once and take the indicated fields in order through bindParts. Bind a supplied count with counted so the native length uses the language width. Preserve selectors, rest, holes, acquisition events and completion. Use tailof for the owned suffix from an array or list view. A split through a loan keeps its span. A rest owner is a separate list. For a moved list with a skipped home, move optional prefix items and remaining ranges into their selected homes with splitOwner. Omit the ordinary indexed read for those positions. */
function writeDestructure(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    design();
}

/** [lld] A staged nullable element with the same delivery type already has the right representation. Preserve a present null. Only project an actual narrower type. Evaluate the stored limit at this point between defaults and acquisitions. Check the fixed zero-based index at check before any following part. When delivery is present, transfer delivery.staged to delivery.binding only after a successful check. Apply delivery.acquire after initialization. A failed check leaves the authored binding vacant. Route a failing bounds check through checkedOperation before acquiring the delivery. */
function writePatternCheck(reading: Reading, frame: mut<Frame>, id: StatementRef, node: PatternCheck<Use>): void {
    design();
}

/** [lld] A stopped right operand, even inside a typed prefix, ends the taken evaluation without replacement or installation. Select the place once. If condition exists, observe old and decide presence or truth. Only the when arm visits value, replace and install. When previous is present select the destination once, store the copy or loan in previous.saved according to its mode and complete previous.old before evaluating the replacement. Use the same native place for final installation. For a conditional replacement, account for StoreCondition.decision on the old-value test. Only the selected arm runs the right side. Prepare the delivered value with storeInput in both the unconditional and conditional paths. Use the declared type of the selected destination expression. A new Node stored into Node | string | null needs the owning sum constructor even if the old Node was just moved into the new one. Preserve a packed address across a previous-value read or conditional store. Save only the logical old value. */
function writeStore(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    design();
}

/** [lld] Select and check the destination once, observe old before right and compute with operation. Use the same replacement and installation path as Store. Use a direct binding or simple field for a single native update. Name a place only for repeated access or an effectful projection. Use the selected saved binding across suspension. A direct read or literal on the right can be the right operand of native arithmetic. Save the old numeric observation before any effectful right side. Evaluate the arithmetic failure at compute with checkedOperation before committing the new value. Preserve a packed address through computation. A compound update loads the old value once before the right operand. */
function writeUpdate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    design();
}

/** [lld] Evaluate source then boundary once. Pass both to checkSplit before constructing either half. Issue both typed spans with the given mode, access interval and disjoint extent. Save a slice descriptor by value. Only a collection place takes a native ref. */
function writeSplit(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    design();
}

/** [lld] Emit the test once. Mark the label boundary before each of the two arms and pass the native if to suspension.branch for direct execution or a resumed entry. Use its actual decision on the two children and allow a missing else. When one explicit alternative cannot be entered, preserve evaluation of the test and emit the live arm directly. A test that is only a truth value leaves nothing, and any other one is kept with `discard`. With no explicit else, only an Impossible no outcome at Use.decision certifies that the false path cannot run. Absence of a decision or an outcome proves nothing. Apply the test handoff before its decision if they are distinct points. Use Use.decision on the actual test, including a proved choice, then complete the normal join on return from the arms. */
function writeBranch(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    design();
}

/** [lld] Bind the subject once. For a single direct named subject compared only to pure labels without guards, bind its selected save to the name. For unguarded arms with supplied label constants use native short-circuit equality in a single if chain. Keep a final default or miss once. Otherwise evaluate the supplied Boolean predicates and guards in arm order. Skip an unreachable key or guard evaluation without erasing earlier tests. Keep required prefixes and emit one shared default body when miss names it. Account for the subject and any guard at their own operations. Use labelChain only on the constant path. Each reached nonconstant key and guard owns its own decision. Finish nested misses from last to first. Keep label credit with Emission.labels. The published Arm.decision names the optional joint test. Direct key tests remain with their own uses. */
function writeChoose(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Choose<Use>): void {
    design();
}

/** [lld] Place the initializer, test before or after the body, and step at the supplied edges. A continue reaches the specified destination through cleanup. Open one boundary around the native loop itself, after initialization. Finish it before onBreak. The same applies after the source of a traversal is prepared. A resumed do or stepped for is already inside its first native iteration. Set the first flag from the entry test and include frame-resident initialization in the preceding segment. Leave a lexical declaration in the scope of its loop. No initialization, test or increment of a retained counter repeats on resume. A resumed protected child skips the step and test prefix. Use advanceStep for the step and any post-test. Seal a pre-test before writing a body that can itself wait. A fresh iteration still takes the checked continue path. Seal the entire loop and its jump boundary as one child of the surrounding native block. Evaluate a one-time initializer before that child. For a step-local initializer enclosing a suspended test, step or body, reserve the empty local before its one-time initialization. Resume guards can then see it even when a step overwrites the value after waiting. On the false guard use the loop statement’s own Leave before the native break. A missing live leave needs no extra departure. */
function writeLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Loop<Use>): void {
    design();
}

/** [lld] Evaluate source once. Use native for only for a compatible protocol, access, unchanged source and close. Emit the selected request, delivery, body and exhaustion. Give a suspending traversal its own child block. Its predecessor evaluates and saves the source once. On resume dispatch to the traversal even if a later sibling also suspends. Reserve the saved producer handle before evaluating its source. Fields already have vacancy-aware storage. Finish the loop boundary and any forwarded jumps inside the same child block before sealing it in the parent. A later sibling cannot put a fresh-only guard around an earlier resume. */
function writeTraversal(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    design();
}

/** [lld] For a synchronous try ending in a reachable scalar return and a finalizer but no live catch, reserve one native result local. The native compiler can crash when a finally containing a Never call encloses an early return. Save the value at its selected arrival, then return after normal completion of finally. A stopping operand produces no value. */
function returnSlot(reading: Reading, frame: mut<Frame>, id: StatementRef, body: StatementRef): ReturnSlot | null {
    design();
}

/** [lld] Protect the body with its actual reachable handler, including entry on a failed end. Omit unreachable catches and finalizers. With neither suite reachable, emit the body and the after event directly. Limit returnSlot to the protected body itself. Restore the enclosing destination before the finalizer and return the saved scalar only after the native try. Emit one source finalizer for all waiting transfers and preserve a locally caught error. Suspend without running the source finalizer. When a guarded finalizer has a single outcome row and neither normal completion nor a leaving edge, the step has no continuation through that block. Give Mojo unreached() after the protected statement. This spells the impossible native fallthrough from the suspension guard and never supplies a successful result. For a multi-statement suite ending in a scalar return, place a single-pass loop inside try. A selected return assigns its local and exits the loop. Use openLoop and finishLoop so an enclosing labelled jump still goes to its original destination. On success forward the saved result to the enclosing slot if present. A throwing or overriding finalizer bypasses forwarding. A sole return needs no loop. Use native protection for ordinary execution. For suspended execution let each suite accept its own generated labels. Never run a handler prefix or consume a second delivery on the way to a finalizer. Keep one lexical native suite. Install a native selector only for differing groups at the resuming fallthrough. Restore the enclosing selector after this protected scope. A waiting result whose storage has an explicit end remains available to the selected displacement. Use protectedStep for it even in an ordinary function. */
function writeProtected(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] A stopped operand, including a stopped typed prefix, transfers at its own operation and produces no return. A void operand evaluates before a payload-free return. Observe and hand off the optional value. Retain the pending result until its delivered arrival or its residual end. An ordinary value entering a wider sum result uses the selected result carrier before the payload is saved. Never wrap a step value in the activation type. For ordinary results convert the deliveredType to the selected output type once. An arm already stored in a sum must not be wrapped again. */
function writeReturnValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    design();
}

/** [lld] Move the original Failure through the indicated scopes and handler, preserving its site and claim. */
function writeThrowValue(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    design();
}

/** [lld] Leave for the selected loop destination after the ordered departure. Carry a native flag only for an intervening loop. */
function writeBreakLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    design();
}

/** [lld] Use the target loop's specified continuation, including an outer step, post-test or next request. */
function writeContinueLoop(reading: Reading, frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    design();
}

/** [lld] Finish a close through its active context and release only the values still held. */
function writeCloseBody(reading: Reading, frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    design();
}

/** [lld] Evaluate and offer once. Keep the owner until acceptance. Use the paused close on rejection. Delegation is a shared traversal with this ordinary item offer. */
function writeOffer(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    design();
}

/** [lld] Render one protected step. Use a native finally when the finalizer cannot pause. A pausing finalizer runs after a one-shot boundary and resumes by its own label without re-entering the protected code. For a terminal finalizer with no fallthrough, seal the native step after the child guard with the unreachable intrinsic. A resume that bypasses the child is not an implicit successful return. Reserve the pending payloads of the selected waiting rows before rendering their source or destination. A local waiting transfer crosses a native suite even when it crosses no pause. A synchronous waiting owner uses one boundary. Its home exists outside the protected suite. Route every arrival through preserve and keep the incoming value there until its selected end or restore. */
function protectedStep(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    design();
}
/** [lld] Render the protected code and catch exactly once. If the catch can pause, use a shared handler block reached by a native exception or by its own labels. Retain a named failure in its selected home. */
function caughtStep(reading: Reading, frame: mut<Frame>, body: StatementRef, choice: Handler | null): Block {
    design();
}
/** [lld] Write the finalizer under each selected entry context. Native labels identify the suspended arm. Restore unchanged waiting transfers only on successful completion. For a synchronous owner emit the suite once under its native route. Restore by selector only on successful fallthrough. A replacing exit bypasses that dispatch. */
function finalStep(reading: Reading, frame: mut<Frame>, id: StatementRef, route: FinalRoute): Block {
    design();
}

/** [lld] Deliver the false outcome to the selected loop leave. A direct native break suffices when there is no checked transfer. Read Loop.exhausted for pre-test, post-test and stepped loops. Only a tested loop has this point. Read its event and current left outcome directly. Follow a Path through its departure, account for Impossible, and use a native break for a local false exit. Never search neighboring phases for that exit. Record both selected test outcomes at each native loop test and retain a work-free left transfer as an explicit obligation. */
function testLoop(reading: Reading, frame: mut<Frame>, test: Use, exhausted: Point | null): void {
    design();
}

/** [lld] Read the Choose at id. At each emitted constant arm call emission.labels(body, cleanup, id, at) once with the original zero-based arm position. The default, miss, dynamic keys and guard receive no label credit. Reuse the evaluated subject throughout the equality chain. Ask `settled` with the last decision of the arm: a settled arm is written without a test and ends the chain, or it is left out. */
function labelChain(reading: Reading, frame: mut<Frame>, id: StatementRef, subject: ExpressionId, at: uint32): void {
    design();
}

/** [lld] Search the remaining runtime arms on a miss. A single key uses its own decision and a group uses Arm.decision after the reached keys have joined. Evaluate a guard only on a hit. Complete its decision only when reached, then the enclosing decision, after the chosen block or remaining search returns normally. An arm without a guard whose decision is `settled` is written directly and ends the search, or is left out, and its test stays only as an effect. Rust and C# decide the same way. */
function runtimeChain(reading: Reading, frame: mut<Frame>, node: Choose<Use>, at: uint32): void {
    design();
}
