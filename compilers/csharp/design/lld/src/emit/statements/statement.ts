import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StatementRef } from "@core/bodies/structure";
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
import type { Use, Suspension, ItemDelivery } from "@program/targets/control/events";

/** [lld] Read body.statement at this child, keeping its source mark and pending context. Dispatch by kind and restore the enclosing block on return. */
export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    design();
}

/** [lld] Enter the given scope, initialize guards, use lexical intervals only when both cleanup successors permit them, visit each child once and retain the exact exit even for an empty block. Apply residual cleanup at a resumed wait without dispatching its saved transfer a second time. */
/** [lld] Open physical or ordered intervals at their proved points. Leave unprotected steps at departures. Close inside out with the original sites and retire the active scope. */
export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    design();
}

/** [lld] Emit the effect and discharge the discarded result. If observation cannot reach handoff, even inside a larger expression, close the unreachable continuation with finishNever. Use the reachability of the observation to identify a terminating operand, including a nested one. */
export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    design();
}

/** [lld] Give a synthetic absence declaration its literal home when absentInput permits, completing the declaration as usual. Write LocalFunction for a reserved lexical closure after observing its captures in order. Otherwise initialize the native binding. When a byref local crosses suspension, use writeStoredLoan to evaluate the loan once and retainLocal for its stable home. A CLR ref cannot survive await or yield. Apply successful acquisition once in either case. If the selected initializer has type never, evaluate its effects and close the block with finishNever. There is no native variable or completed installation on that path. A captured loan also requires a stable descriptor at its declaration, before a closure can refer to it. A lexical function owns the same initialization phases as its expression. Apply its Complete and native outcomes at the declaration. For an owned local with a duty and no source initializer, use default storage so the CLR accepts a read in a finally reached only after initialization. For an uninitialized conditional owner also retain the declaration at its source position. A later projection can require a stable cell there even for an owner without a duty. The guard prologue reserves the descriptor only. No live flag changes on reserving storage. Determine whether the initializer returns by its own observation. A stopping child can make a value-typed aggregate unreachable. Emit only its reached effects and the stopping operation, with no assignment. For a named loan with storedLoan retain the descriptor just as for an anonymous save. A field of this loan can supply another stored loan in a nested block. Finish a lexical function at its named FunctionValue.complete after the captures. A borrowed local that supplies a borrowed interface keeps its selected backing through the delivery. */
/** [lld] A converted field initializes an owned local by value. Use the existing materialized form also for a confined read of that projection. */
export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    design();
}

/** [lld] Evaluate the subject once. Bind each field, selector and rest in order at the supplied acquire event. Move each present skipped element and any unbound suffix into skipped in source order. A rest binding consumes that suffix instead. Release skipped only through its selected cleanup. Pass the evaluated source to bindParts and complete once after it returns. */
export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    design();
}

/** [lld] Evaluate the limit once after preceding defaults and check the index. Only on success transfer delivery.staged into delivery.binding and apply delivery.acquire. */
export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    design();
}

/** [lld] Select the destination once. Test condition.old if present, evaluate value only in the writing arm and replace once. When the right side has no reachable observation, finish its effects inside the selected arm. Neither replace nor install can execute. Select the representation of the actual place, including unionRead for a stored UnionLoan. Only an owned tagged destination receives a tagged value. If the selected condition has no reachable replacement, account for its test and omit the impossible operation. Record the native condition at condition.decision even when only the skipped path remains. Complete it on a normal join. Select a saved old value in its declared form. If the old home holds a union descriptor, lend the selected destination once before the right side or replacement. Reachability of replace determines whether installation can start. A prefixed right operand can observe the saved old value before a later operation stops. On that path finish the stopping expression without attempting replacement. */
export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    design();
}

/** [lld] Observe old before right. Compute in the selected width and retain the old occupant until replacement. When the right observation cannot be reached, emit its stopping operation and omit the computation, replacement and installation. Protect the arithmetic at Update.compute, keep its result through the normal completion and only then evaluate the replacement transfer. Use the same prepared place for old and install. A field on a native value local needs no ref temporary. A required snapshot of the old value remains independent of the place. Use left operand evaluation for an ordinary local numeric snapshot only if nothing is emitted before the right operand and the snapshot is private to the update. */
export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    design();
}

/** [lld] Check the evaluated boundary once and bind the two views over the same backing with their specified rights. The two windows use their evaluated range representation. In particular a managed window keeps its backing when stored in another object. */
export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    design();
}

/** [lld] When an arm is unreachable, evaluate and discard the original test once and emit only the reachable child. Otherwise emit if and optional else with separate native blocks, preserving the condition and both named exits. Complete the named predicate after the chosen arm rejoins normally. A guard or key has its own point. With a single reachable arm, evaluate and discard the original test once. Do not create a constant predicate statement for an omitted if. */
export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    design();
}

/** [lld] Bind the subject once. Use a switch for compatible cases and ordered conditions for dynamic keys and guards. Keep miss. Explicit unreachable arms cannot fall through to the statement after the switch. For constant labels use the shared operation on the arm at the native label. Shared owns its covered comparisons and final test. An ordered key or guard uses writeTest so its handoff stays on the tested edge. At each constant arm use emission.labels with the original zero-based arm position including skipped defaults. Subject and guards retain their own signals. When the default and a key share a child, put both labels on one native case. */
export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    design();
}

/** [lld] Place initial, test, body and step at the given phases, respecting testAfterBody and exact continue destinations. Place the implicit Leave in the negative test branch. When it has work expand the test, including a trailing do test. A source break already has a separate departure. For a test that can exit, follow left at Loop.exhausted when present. Keep this path separate from onBreak and from the explicit step. Finish a reached test decision on its ordinary exit before the loop break arrival. */
/** [lld] A numeric range proof is independent of the native loop spelling. Select the native counted header only for a single declaration and simple advance with an unexpanded precondition and no continue crossing an inner loop. Discharge the local step label when the header executes its advance. Leave compound or protected work in its selected block. */
export function writeLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: Loop<Use>): void {
    design();
}

/** [lld] Keep the cursor type on its reference even under a collection or item context. Observe Traversal.source.save before selecting the iteration form. Keep a suspended readonly list descriptor by value when sourceUnchanged and the selected source binding does not require an address. Use foreach for a stable source and a value item when request and close match. Otherwise use the supplied protocol, item and destinations. Exclude escaping or address-bearing items from foreach. A direct by-value iteration variable has the collection element representation even for a read sum. Convert it at an actual borrowed use. For a native loop write the request alternatives at the native test. Explicit producers and cursors take the exhausted path inside the negative arm before any read of Current. Account for the named request decision and possible native failure at iteration. Complete the request on its normal join. A byref item requiring a retained loan needs the element address and excludes ordinary foreach. Use one counter slot for the initializer, bound test, advance and indexed delivery. A synchronous owned producer is consumed once, so use foreach without a stable collection proof if the CLR enumerator owns close and there is no separate transfer. Mutable iteration variables, nontrivial deliveries and closures that retain the item need their own slot. */
export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    design();
}

/** [lld] Use CLR protection for every reachable finalizer. Compile the finalizer before the protected body to discover context-dependent cleanup. An escaping error supersedes the pending result. Await keeps ordinary CLR suspension. Use the supplied body and handler offers to choose the reader for a yielding protected region. Complete normal flow at Protected.after. */
export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    design();
}

/** [lld] Evaluate once. Carry a result through cleanup, keeping its support and displacement work until arrival. If an operand aborts before the return handoff or leaves only a void CLR effect where a result is required, stop at finishNever instead of emitting an empty return. For a routine returning Loan<T>, evaluate the return operand once with writeStoredLoan and transport the descriptor by value through any finalizer. */
/** [lld] Mark a direct ref result during evaluation. If the conditional already returned in both arms, account for the departure once without another return. A surrounding finally remains outside the arms. Never move a remaining cleanup after a return. If the leave cannot deliver this value and its type differs from the caller result, evaluate it independently of the caller result. Use writeInto for an owned ReturnResult with a pending payload, targeting the checked binding type. Otherwise keep the operand in its own type. Perform the same departure and retain its pending home. A void result then uses an empty return. For another result use the shared displacedExit so native finally runs without entering a handler or manufacturing a result. */
export function writeReturnValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ReturnValue<Use>): void {
    design();
}

/** [lld] Throw the same language failure through the selected cleanup and handler. */
export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    design();
}

/** [lld] Follow the selected exit, using a label for an outer loop or intervening switch. */
export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    design();
}

/** [lld] Reach the actual step or post-test. Preserve this iteration's outstanding work. */
export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    design();
}

/** [lld] Finish the activation with its supplied reason and closing context. */
export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    design();
}

/** [lld] Convert one value to the selected element type. Complete transfer, emitOffer and resume. A yield* is already a Traversal with this same Offer. At the yield itself, handle the successful handoff at waiting.point, including its delivered binding. Closed has a separate path. The next request resumes at waiting.resume. */
export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    design();
}

/** [lld] Write one embedded body into its own lexical block. */
export function child(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    design();
}

/** [lld] Evaluate each ordered test up to the first hit and each guard only after a hit. An arm sharing its child with the miss jumps there after its guard succeeds. Emit the child just once, keeping its declarations in one scope. A separate Arm.decision tests the joint key result once. Join the guard then the enclosing decision after the selected body or the remaining search returns normally. Skip the guard join if no key matched. An abrupt transfer bypasses joins. An absent joint decision does not imply a single key. A final exhaustive arm finishes its reached key tests before the common body. It has no subsequent search to reject into. Pass each arm to testArm and emit each body here. */
function decisions(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    design();
}

/** [lld] Advance the saved cursor once per request. Break on absence after the selected exhaustion transfer. Deliver only the present payload and keep the iterator across continues. Protect explicit close when supplied. Select the arm through armOf so a read union uses its descriptor instead of owned storage. The null comparison is Cursor.advance.decision. True completes on the empty path before exhaustion. False reaches item delivery. Do not treat the request point as this comparison. Pass the non-empty result to cursorItem. The ordinary delivery writer owns the item declaration. */
function writeCursor(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
    body: uint32,
): void {
    design();
}

/** [lld] Write a reachable arm normally. For an explicit arm excluded by shared reachability emit an unreachable throw, so C# cannot introduce a new path past this switch. */
function switchBody(frame: mut<Frame>, source: Source, id: StatementRef): uint32 {
    design();
}

/** [lld] Use a saved reader. Request inside each iteration, run the failed or exhausted transfer only on that outcome and deliver the item only on success. The selected close runs outside the body. */
function writeProducer(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    body: uint32,
): void {
    design();
}

/** [lld] Write the lexical native finalizer once. If emission needed a selector, initialize it outside the protected body and let each incoming FinalizeAt set it. Keep the ordinary CLR pending transfer. Push the finalizer identity only while writing its child, then restore the enclosing finalizer. A pending owned result with a duty may be displaced by a failing native finally. Reserve its supplied payload home before the protected region so cleanup can name it. */
export function nativeFinally(frame: mut<Frame>, source: Source, last: StatementRef): uint32 {
    design();
}

/** [lld] Emit one source protected body with its live handler and optional native finalizer. Protected.offers decides whether a handler must run outside catch and whether the body needs a reader. */
export function protectedRegion(frame: mut<Frame>, source: Source, node: Protected, finalizer: uint32 | null): void {
    design();
}
