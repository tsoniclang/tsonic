import type { Shape } from "../../layout/model/shape.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Address } from "../frame/address.js";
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
import type { BindingRef, Point, StatementRef } from "@core/bodies/structure";
import type { Statement, Variable } from "../../tree/statement.js";
import type { uint32, mut } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Dispatch the selected statement directly. Keep recursion in this file and use native fragments for children requiring preparation. */
/** [lld] Read body.statement(id) once at the visit. Skip an unreachable row before entering its scope. Omit a handler or finalizer whose statement has no selected entry. Dispatch by its closed kind. Keep the parent site and pending context across each child. */
export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    design();
}

/** [lld] Choose the native producer loops among the children. Enter the named scope even if empty. Initialize the region once. The active native finalizer enters directly, without executing a transfer on its entry row. Emit children in order and transfer at fallthrough. Open native intervals only between reachable children. Leave a declaration without a value to the next child if that child stores the whole binding without a condition. Before a decomposition fill Frame.partNames. Its end stays on the fallthrough. Write the selected departure even on a resumesWaiting fallthrough. Its success chain can have residual work. Use resumeWaiting after that cleanup. */
export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    design();
}

/** [lld] Request the value, including a stopping prefix result. Preserve effects, faults, ownership and discarded-result ends of the supplied use. */
export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    design();
}

/** [lld] Evaluate the optional initializer with Frame.declaring set to this statement, then initialize its previously chosen home at complete. Restore the previous declaration afterwards. Leave a failed acquisition outside the live interval. */
export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    design();
}

/** [lld] Declare a part under the local in Frame.partNames if there is one, and let its name stand for the part. Save count at acquisition, hold skipped positions and any unclaimed tail in source order. Complete the source handoff after acquiring the parts. Use ArrayPattern for private dense consecutive immutable destinations without a count check, acquisition work or holes. A missing counted position supplies null. Otherwise bind once, preserving selectors, holes, defaults, checks, acquisitions and rest in the selected order. */
export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    design();
}

/** [lld] Evaluate PatternCheck.limit here, after any earlier default. Compare index at check. On success only, deliver the exact staged value and key to delivery.binding and finish its acquire point when supplied. */
export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    design();
}

/** [lld] Prepare a selected store value once. Declare a granted list prefix before the prepared statements and pass its held suffix to replacement. */
function storeValue(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>, destination: Address): void {
    design();
}

/** [lld] Select the destination once. Deliver the right operand to the type of the destination before ending the displaced value. Bind the old operand at Store.previous.old to Store.previous.saved before evaluating the right side, copying for Observe or lending for Acquire. Use Store.condition.old, presence, decision and when on that same place. Only the writing branch evaluates the right side, replaces and installs, including installation after a failed old end. Declare the binding here if Frame.unset names it. */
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

/** [lld] Observe one subject and finish its distinct handoff with testInput. Write switch only for unguarded Arm.constants using native strict equality. For each arm whose keys become native labels, call emission.labels(body, cleanup, id, index) once with its zero-based position in all arms. A default shares the miss child and has no label call. Emit a common last body only at miss. Preserve all tested prefixes and guards, skipping only certified plain equalities for that fallthrough. Otherwise use keys as ordered boolean tests against the saved subject. Check keys until a match, consume a separately supplied decision for the group on that match flag, guard only on a match, and use miss only when needed. */
export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    design();
}

/** [lld] Emit initializer, selected pretest or posttest, body and step. Write the step before the body. If it is one expression, put it into the header and record in Frame.steps that a native continue runs it. Put an initial declaration of one variable that is not captured into the header too. Otherwise write the initial statement before the loop and the step after the body with a labelled block where a continue needs it. */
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

/** [lld] Use native try, catch and finally when they carry the exact waiting context. Read Protected.offers.body for the source catch rethrow while closing. Read offers.body and offers.handler for a close reaching the finalizer, and offers.finalizer for a close inside it. Use preserveClose only when finalizer is present, offers.finalizer is true and offers.body or offers.handler is true. That wrapper serves a yield inside the finalizer while a close is in progress. Errors replace pending transfers and await keeps ordinary suspension. A return, break or continue cannot leave a finalizer. A catch skipped by a selected failure rethrows the same error before binding its payload. Its flag is local to this execution of the protected statement. Allocate the selected cell at catch entry when required. Bind the selected error and retain a pending payload when displacement has work. */
export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] Represent the optional returned value for the closed result, using its payload in a Task body, before departing. Keep the result and key live while an error in an intervening finalizer may replace them. */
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

/** [lld] Label the body only when a continue requested the route through the selected step or test. The ends of a completed body stand inside the label, because a continue leaves with its own. Apply the same rule to traversals. */
export function loopBody(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    body: StatementRef,
    onContinue: Point,
): void {
    design();
}

/** [lld] Record in Frame.partNames each part without a name of the author that one of the directly following declarations takes whole. The part is a binding without a cell or a key, its type is its own copy and equals the type of the local, and the local has no cell and no key. Stop at the first other statement. */
function nameParts(frame: mut<Frame>, source: Source, node: Sequence, position: uint32): void {
    design();
}

/** [lld] After the declarations let the local in Frame.partNames stand for each of its parts in Homes. */
function standForParts(frame: mut<Frame>, source: Source, node: Destructure<Use>): void {
    design();
}

/** [lld] The home that a decomposition declares for this part: its local in Frame.partNames, or its own home. */
function partHome(frame: Frame, source: Source, slot: BindingRef): BindingRef {
    design();
}

/** [lld] The local of a declaration without a value if the next statement stores the whole of it. That store then declares it. */
function declaredLater(frame: Frame, source: Source, id: StatementRef, next: StatementRef): BindingRef | null {
    design();
}

/** [lld] Write the step of a loop into statements of their own. */
function loopStep(frame: mut<Frame>, source: Source, node: Loop<Use>): IdList<Statement> {
    design();
}

/** [lld] The step as the one expression of a header, or null if it needs statements. */
function headerStep(frame: Frame, items: IdList<Statement>): ExpressionId | null {
    design();
}

/** [lld] The declaration directly before a loop as the variable of its header. A closure must not capture it, because JavaScript gives each round a variable of its own. */
function headerVariable(frame: Frame, source: Source, id: StatementRef, items: IdList<Statement>): Variable | null {
    design();
}
