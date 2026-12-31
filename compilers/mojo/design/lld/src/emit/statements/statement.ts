/** [lld] Carry proven presence after an unguarded absent arm, including in a mixed switch. A failed guard does not prove presence. */
/** [lld] Keep the actual carrier of the saved or named subject for the entire label chain. A direct read of a binding uses its own representation, before any conversion of the delivered argument. */
/** [lld] Preserve the exact step on each path. For an ordinary continued pre-test loop with a single local advance, keep the condition in the header. A proven range supplies its own advance. Otherwise attach the assignment only to the destination loop and emit it on normal fallthrough. Keep the original guarded back edge for suspension, finalization, a compound step or a post-test. */
/** [lld] Attach the published label to the actual for or while after writing a source loop, including a counted loop, a traversal or a producer. */
/** [lld]
 * Owns: The single recursive dispatcher for selected statements.
 * Data and work: A protected step can catch failures of the running body. A failure on close passes handlers
 *   around the suspended body. Preserve handlers inside the finalizer.
 * Excludes: Calling a verifier walker or recovering loops from instruction order.
 * If the protected segment cannot raise in Mojo, omit an unreachable native handler and exclude its failures from enclosing protection.
 */

import { design } from "../../../design.js";
import { Sequence, Branch, Choose, Loop, Traversal, Protected } from "@core/bodies/statements";
import type { Handler as CatchSuite } from "@core/bodies/statements";
import type { StatementRef } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import { FinalRoute } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { LabelSubject } from "./choices.js";
import { Block } from "../../tree/block.js";

/** [lld] Read body.statement(id). Omit a statement only when its shared entry is unreachable in every context. For a reachable statement retain its source span and dispatch its closed kind once. Descend only through named statement children and expression uses. Record each test at its own operation with decide. Only shared grants implicit sequencing credit. A skipped form gets no credit. Attach the selected non-sequence site to the native span only when that span exists. */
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

/** [lld] Emit the test once. Mark the label boundary before each of the two arms and pass the native if to suspension.branch for direct execution or a resumed entry. Use its actual decision on the two children and allow a missing else. When one explicit alternative cannot be entered, preserve evaluation of the test and emit the live arm directly. A test that is only a truth value leaves nothing, and any other one is kept with `discard`. With no explicit else, only an Impossible no outcome at Use.decision certifies that the false path cannot run. Absence of a decision or an outcome proves nothing. Apply the test handoff before its decision if they are distinct points. Use Use.decision on the actual test, including a proved choice, then complete the normal join on return from the arms. */
function writeBranch(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    design();
}

/** [lld] Bind the subject once. For a single direct named subject compared only to pure labels without guards, bind its selected save to the name. For unguarded arms with supplied label constants use native short-circuit equality in a single if chain. Keep a final default or miss once. Otherwise evaluate the supplied Boolean predicates and guards in arm order. Skip an unreachable key or guard evaluation without erasing earlier tests. Keep required prefixes and emit one shared default body when miss names it. Account for the subject and any guard at their own operations. Use labelChain only on the constant path. Each reached nonconstant key and guard owns its own decision. Finish nested misses from last to first. Keep label credit with Emission.labels. The published Arm.decision names the optional joint test. Direct key tests remain with their own uses. */
function writeChoose(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Choose<Use>): void {
    design();
}

/** [lld] Search the remaining runtime arms on a miss. A single key uses its own decision and a group uses Arm.decision after the reached keys have joined. Evaluate a guard only on a hit. Complete its decision only when reached, then the enclosing decision, after the chosen block or remaining search returns normally. An arm without a guard whose decision is `settled` is written directly and ends the search, or is left out, and its test stays only as an effect. Rust and C# decide the same way. An arm without a key and without a guard is the rest and is written without a test. */
function runtimeChain(reading: Reading, frame: mut<Frame>, node: Choose<Use>, subject: LabelSubject, at: uint32): void {
    design();
}

/** [lld] Give the last emitted native loop a leading source label when present. */
function loopLabel(frame: mut<Frame>, label: string | null): void {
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

/** [lld] Protect the body with its actual reachable handler, including entry on a failed end. Omit unreachable catches and finalizers. With neither suite reachable, emit the body and the after event directly. Limit returnSlot to the protected body itself. Restore the enclosing destination before the finalizer and return the saved scalar only after the native try. Emit one source finalizer for all waiting transfers and preserve a locally caught error. Suspend without running the source finalizer. When a guarded finalizer has a single outcome row and neither normal completion nor a leaving edge, the step has no continuation through that block. Give Mojo unreached() after the protected statement. This spells the impossible native fallthrough from the suspension guard and never supplies a successful result. For a multi-statement suite ending in a scalar return, place a single-pass loop inside try. A selected return assigns its local and exits the loop. Use openLoop and finishLoop so an enclosing labelled jump still goes to its original destination. On success forward the saved result to the enclosing slot if present. An error in the finalizer replaces the pending return, bypasses forwarding and releases any displaced owner. A return, break or continue cannot leave the finalizer. A permitted await can suspend cleanup. A finalizer cannot offer an item. A sole return needs no loop. Use native protection for ordinary execution. For suspended execution let each suite accept its own generated labels. Never run a handler prefix or consume a second delivery on the way to a finalizer. Keep one lexical native suite. Install a native selector only for differing groups at the resuming fallthrough. Restore the enclosing selector after this protected scope. A waiting result whose storage has an explicit end remains available to the selected displacement. Use protectedStep for it even in an ordinary function. */
function writeProtected(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] The switch as a native match: one case for each label, and the rest behind `case _`. */
function writeMatch(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: Choose<Use>,
    subject: ExpressionId,
): void {
    design();
}

/** [lld] Read the Choose at id. At each emitted constant arm call emission.labels(body, cleanup, id, at) once with the original zero-based arm position. The default, miss, dynamic keys and guard receive no label credit. Reuse the evaluated subject throughout the equality chain. Ask `settled` with the last decision of the arm: a settled arm is written without a test and ends the chain, or it is left out. */
function labelChain(reading: Reading, frame: mut<Frame>, id: StatementRef, subject: LabelSubject, at: uint32): void {
    design();
}

/** [lld] Render the protected code and catch exactly once. Compare Frame.mark before and after the protected body, before emitting the handler. When the body introduced resume labels, propagate the caught failure during close before binding it or entering either form of the handler. A handler inside cleanup has no such labels. If the catch can pause, use a shared handler block reached by a native exception or by its own labels. Retain a named failure in its selected home, which receives it in the native handler. A handler that waits is divided into parts, so its error without a field gets a home outside of the parts. */
function caughtStep(reading: Reading, frame: mut<Frame>, body: StatementRef, choice: CatchSuite | null): Block {
    design();
}

/** [lld] Write the finalizer under each selected entry context. Native labels identify the suspended arm. After successful fallthrough of an explicit suite, restore the waiting transfer once, including after local ends. Event.resumesWaiting alone would miss a fallthrough with cleanup work. For a synchronous owner emit the suite once under its native route. Restore by selector only on successful fallthrough. A replacing failure bypasses that dispatch. A return, break or continue cannot leave the finalizer. A permitted await can suspend there. */
function finalStep(reading: Reading, frame: mut<Frame>, id: StatementRef, route: FinalRoute): Block {
    design();
}

/** [lld] Render one protected step. Use a native finally when the finalizer cannot pause. A pausing finalizer runs after a one-shot boundary and resumes by its own label without re-entering the protected code. For a terminal finalizer with no fallthrough, seal the native step after the child guard with the unreachable intrinsic. A resume that bypasses the child is not an implicit successful return. Reserve the pending payloads of the selected waiting rows before rendering their source or destination. A local waiting transfer crosses a native suite even when it crosses no pause. A synchronous waiting owner uses one boundary. Its home exists outside the protected suite. Route every arrival through preserve and keep the incoming value there until its selected end or restore. */
function protectedStep(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] Request once per round. The enclosing traversal owns the loop boundary and onBreak. Finish the native close before forwarding an outer jump. For Cursor, source.save names the receiver initialized once before the loop. Its advance call already addresses that binding. Use a byte cursor for Scalars and advance it by the UTF-8 width of the yielded code point. Elements advance one position using a UInt32 cursor matching counted. Save a Span by value since the view already carries the origin. A native for iterator binds a borrowed item as an exposed place. If the item needs its own frame field or guarded slot, deliver the iteration value into that selected home. Keep scalar byte cursors at native Int. Run exhausted only on the empty answer. Producer uses a consuming next(loop) for a synchronous generator or asks and arrived for an asynchronous generator. A successful answer gives the retained sequence address and one takeitem of the item type. Honor any pending delivery. When the direct exposed item was never requested as a native operand, leave For.binding empty. Preserve iteration, delivery, body and all exits. Use the native List iterator only for a Copyable element, using the same copy convention as the type declaration. Index other lists and deliver the selected place. Use the selected source.save directly for an acquired indexed source. For a resumable traversal initialize the selected position once before entry. Perform request, stop, delivery and increment only on a fresh iteration. Re-enter the body at its own continuation without replaying the request. The native index of a scalar traversal is the byte position, converted from its UInt32 home at the text boundary. Keep a step-local item and the instructions using it in the same native suite. Only separate delivery from its body when the selected item lives in a field. Use Cursor.advance.decision for the native null test after the result or resumed result is available. Yes exhausts. No proceeds to delivery. Complete the selected decision once at its normal join, including exhaustion without an item. A borrowed element of a native collection has owner layout in the loop. Bind its native read carrier with lentValue before emitting reads. */
export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}

/** [lld] Keep the owned producer in one vacancy-aware home. A pending request has moved its handle to the child chain. On a delivered item refill the same home before entering user code. A failed or exhausted request has no owner left. Only the selected exit's EndValue closes a held producer on an early exit. No defensive finalizer around the loop. The request owns both failure and exhaustion. Reuse source.save when supplied. Its acquisition filled the home once. Each route consumes the physical occupant once. */
function producer(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}
