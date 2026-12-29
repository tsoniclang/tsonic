import type { Shape } from "../../layout/model/shape.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Stored } from "../frame/address.js";
import type { Block } from "../../tree/block.js";
import type { ExpressionId } from "../frame/expression.js";
import { design } from "../../../design.js";
import type {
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
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import type { uint32, mut } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Walk } from "./iteration.js";

/** [lld] Dispatch the selected statement directly. Keep recursion in this file and use native fragments for children requiring preparation. */
/** [lld] Read body.statement(id) once at the visit. Skip an unreachable row before entering its scope. Omit a handler or finalizer whose statement has no selected entry. Dispatch by its closed kind. Keep the parent site and pending context across each child. */
export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    design();
}

/** [lld] Enter the named scope even if empty. Initialize the region once. The active native finalizer enters directly, without executing a transfer on its entry row. Emit children in order and transfer at fallthrough. Open native intervals only between reachable children. Its end stays on the fallthrough. Write the selected departure even on a resumesWaiting fallthrough. Its success chain can have residual work. Use resumeWaiting after that cleanup. */
export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    design();
}

/** [lld] Request the value, including a stopping prefix result. Preserve effects, faults, ownership and discarded-result ends of the supplied use. */
export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    design();
}

/** [lld] Evaluate the optional initializer, then initialize its previously chosen home at complete. Leave a failed acquisition outside the live interval. */
export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    design();
}

/** [lld] Save count at acquisition, hold skipped positions and any unclaimed tail in source order. Use ArrayPattern for dense consecutive immutable destinations without acquisition work or holes. Otherwise bind once, preserving selectors, holes, defaults, checks, acquisitions and rest in the selected order. */
export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    design();
}

/** [lld] Evaluate PatternCheck.limit here, after any earlier default. Compare index at check. On success only, deliver the exact staged value and key to delivery.binding and finish its acquire point when supplied. */
export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    design();
}

/** [lld] Select the destination once. Deliver the right operand to the type of the destination before ending the displaced value. Bind the old operand at Store.previous.old to Store.previous.saved before evaluating the right side, copying for Observe or lending for Acquire. Use Store.condition.old, presence, decision and when on that same place. Only the writing branch evaluates the right side, replaces and installs, including installation after a failed old end. */
export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    design();
}

/** [lld] Evaluate the destination once. Bind Update.saved to the old observation before completing old and starting right, preserving the named value across a suspension or mutation. For null, use the old operand directly or name it before a native prefix. Protect the arithmetic alone at Update.compute, after both operands and before replacement. Preserve any cleanup on failure. Report the supplied numeric operator label at a failing check. */
export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    design();
}

/** [lld] Observe the source value and boundary once. At a fallible Split.begin call Whole.check on the prefix before granting either right. Preserve failure cleanup at that point, preserving both supplied intervals and access modes without copying either backing. */
export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    design();
}

/** [lld] Write the tested use and its yes and optional no children with their own decision paths. Complete the supplied decision once at the normal join, including when one arm is empty. Preserve the conditional position of any prefix. */
export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    design();
}

/** [lld] Read whether the final tested arm and miss have identical statement references in this selection. A retained predicate can still do work on the way to that one destination. */
function terminalMiss(node: Choose<Use>, position: uint32): boolean {
    design();
}

/** [lld] Observe one subject. Write switch only for unguarded Arm.constants using native strict equality. For each arm whose keys become native labels, call emission.labels(body, cleanup, id, index) once with its zero-based position in all arms. A default shares the miss child and has no label call. Emit a common last body only at miss. Preserve all tested prefixes and guards, skipping only certified plain equalities for that fallthrough. Otherwise use keys as ordered boolean tests against the saved subject. Check keys until a match, consume a separately supplied decision for the group on that match flag, guard only on a match, and use miss only when needed. */
export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    design();
}

/** [lld] Emit initializer, selected pretest or posttest, body and step. Preserve distinct break and continue destinations, using a labelled step block where required. */
export function writeLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: Loop<Use>): void {
    design();
}

/** [lld] Bind the source once. Choose the supplied protocol, then request, deliver, visit the body, exhaust and close on their actual edges. A continue resumes the named point. */
export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    design();
}

/** [lld] Write the finalizer once before its protected body. Each event asks for its own groups. Restore the enclosing lexical finalizer on exit. */
function finalizerBlock(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    design();
}

/** [lld] Use native try, catch and finally when they carry the exact waiting context. Read Protected.offers.body for the source catch rethrow while closing. Read offers.body and offers.handler for a close reaching the finalizer, and offers.finalizer for a close inside it. A catch skipped by a selected failure rethrows the same error before binding its payload. Its flag is local to this execution of the protected statement. Use preserveClose for an affected finalizer with a possible overriding leave or guarded offer of its own. Allocate the selected cell at catch entry when required. Bind the selected error and retain a pending payload when displacement has work. */
export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] Represent the optional returned value for the closed result, using its payload in a Task body, before departing. Keep the result and key live while an intervening finalizer may replace them. */
export function writeReturnValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ReturnValue<Use>): void {
    design();
}

/** [lld] Transfer the selected error once through the supplied cleanup and handlers. Preserve the original site. */
export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    design();
}

/** [lld] Depart to the selected enclosing loop break label after intervening ends. */
export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    design();
}

/** [lld] Depart to the indicated test, step or request, including intervening finalizers. */
export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    design();
}

/** [lld] Follow the checked close transfer with its pending context, preserving a replacement failure. */
export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    design();
}

/** [lld] Evaluate the offer once. Bind the represented item to each distinct selected Resumption.offer for observable release and yield the same item. Transfer on delivery and end any held offer on its supplied close path. Begin a guarded close before the closed-path work. */
export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    design();
}

/** [lld] Consume the prefix of an owned growable list, or copy the tail of a fixed source into the selected list representation. */
function restValue(frame: mut<Frame>, shape: Shape, value: ExpressionId, first: uint32): ExpressionId {
    design();
}

/** [lld] With rest, preserve the occupied holes before moving the list. Without rest, remove the named elements, retaining all other items and any tail in source order. */
function skippedItems(
    frame: mut<Frame>,
    value: ExpressionId,
    positions: IdList<Expression>,
    rest: boolean,
): ExpressionId {
    design();
}

/** [lld] Visit the selected statement once in a nested native block. */
export function block(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    design();
}

/** [lld] At a return, apply the statement's selected Convert and Install completions before Leave, including guard writes for a waiting result. Emit the Leave event and return its selected pending payload home, if any. */
function leave(frame: mut<Frame>, source: Source, id: StatementRef): BindingRef | null {
    design();
}

/** [lld] Evaluate a return or error once before explicit exit work. Reuse the same payload written by Use.save. Otherwise write the selected pending home with storeSlot before explicit cleanup. Preserve the base and optional key separately. Use the native expression only if both installation and departure are silent. */
function exitingValue(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    result: Stored,
    saved: BindingRef | null,
): ExpressionId {
    design();
}

/** [lld] Emit a pretest or posttest at its selected phase. False takes the implicit exit. Only a true result rejoins the test before the next iteration. Use the native header expression for a quiet test with no prefix. Otherwise write a conditional break, taking the supplied Loop.exhausted leave only on false. */
function loopTest(frame: mut<Frame>, source: Source, loop: Loop<Use>): ExpressionId | null {
    design();
}

/** [lld] Label the body only when a continue requested the route through the selected step, test or continuation work. Apply the same rule to traversals. */
export function loopBody(frame: mut<Frame>, source: Source, id: StatementRef, body: StatementRef): void {
    design();
}

/** [lld] For Cursor the source’s Use.save has initialized the cursor home. The selected advance reads it directly, with no extra source read. Use native iteration for compatible stable elements, scalars or producers. Otherwise emit the selected request and caller-supplied advance child at its loop position. */
/** [lld] Use an explicit producer advance for a producer with request work or a selected close duty. This keeps next failure, exhaustion and early close distinct. Complete the cursor request after saving the whole returned value. At its supplied null test take exhaustion on null, otherwise deliver the selected item once. Exhaustion and abrupt close stay separate. */
export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): void {
    design();
}
