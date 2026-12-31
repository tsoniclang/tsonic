/** [lld]
 * Owns: One projected cleanup per physical representation and its direct entry labels.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains.
 * For both an ordered suffix and a general action, record a terminal Finish on the whole selected failure departure, including its continuation even when Mojo can pass the failure through. The immediate task boundary catches it.
 * When an action has no failure edge, contain a possibly raising representation of its proven nonfailing end locally, independently of failures elsewhere in the routine. Such a guard adds no escaping raise.
 */

import { design } from "../../../design.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Point, BindingRef } from "@core/bodies/structure";
import type { uint32, mut, ImplicitlyCopyable } from "@platform/core";
import type { List } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import type {
    Cleanup,
    Region,
    Action,
    StepRef,
    Entry,
    OrderedStart,
    InstallValue,
} from "@program/targets/control/cleanup";
import { EntryKey } from "@program/targets/control/events";
import type { Departure, Event, Outcome } from "@program/targets/control/events";
import { Installation, GroupedOutcome } from "./route.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { Block } from "../../tree/block.js";
import { Handler } from "../../tree/statement.js";

/** [lld] Project once using retained bindings and the types requiring a planned end through a loan. Keep distinct replacement plans even in a scope with a null region. */
export function projectCleanup(body: SelectedBody, retained: List<BindingRef>, through: Uint32Vector): Cleanup {
    design();
}

/** [lld] Allocate each projected flag once per activation. Use initial values at routine entry, including regions with no sequence. A suspended routine keeps the bits in its frame across calls to step. A null Region.enter means routine initialization. Use InitialFlag.initialRead at the declaration for a routine flag. The producer accounts for multiple entry paths of a finalizer when deciding whether the initial value must be written. A false initialRead leaves only a typed declaration. At a fresh lexical entry write only flags with initialRead, preserving all later assignments and uses. */
export function initializeFlags(reading: Reading, frame: mut<Frame>, suspended: boolean): void {
    design();
}

/** [lld] Read the named entry. The projected first Entry alone owns the change list. Sample its guards before applying it once, including a continuation, a failed end and NoWork. Neither an Event nor a Departure applies changes. Emit PassOn, EnterCleanup or Handler according to the selected failure disposition. `stop` names the native statement that ends the chain early: an exit out of a native `try` with a handler emits the ends inside of that `try` and leaves the rest to the statement behind it. */
export function enterCleanup(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    design();
}

/** [lld] Push one snapshot per Entry.sample in order before changes. Pop exactly this entry’s snapshots before proceeding to success. Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. Use Cleanup.first once for an external key. Drive only effective Entry.success keys until arrival. `stop` has the meaning of `enterCleanup`. The caller places the block. */
export function entryBlock(
    reading: Reading,
    frame: mut<Frame>,
    key: EntryKey,
    installation: Installation | null,
    stop: EntryKey | null,
): void {
    design();
}

/** [lld] Match Region.enter to Sequence.enter with samePoint. Initialize routine flags once and reset named flags only at their own fresh entry. Return whether a prefix was written. Use the core structure samePoint comparison for scope entries. Skip an initial write only when InitialFlag.initialRead is false. Report a prefix only if some write was emitted. */
export function enterScope(frame: mut<Frame>, region: Region | null, point: Point): boolean {
    design();
}

/** [lld] The native arm has already emitted through the end of its general plan. Distinguish this from reaching a join without a pending installation. */
class Finished implements ImplicitlyCopyable {}

type Remaining = Installation | Finished | null;

/** [lld] Compare the whole supplied step identity including the owning body and general. */
function atJoin(step: StepRef, stop: StepRef | null): boolean {
    design();
}

/** [lld] Walk normal successors up to stop. At Guarded pass its supplied join as the stop for each arm. When both arms reach it with the same pending installation and vacancy, emit their common continuation once after the conditional. A null join has no shared successor. Never search the plan for a join or combine failure contexts. */
function writeUntil(
    reading: Reading,
    frame: mut<Frame>,
    start: StepRef | null,
    stop: StepRef | null,
    installation: Installation | null,
): Remaining {
    design();
}

/** [lld] Both arms inherited the very same prepared value. They can discharge it, keep it or vacate the old native cell. Share a successor only when the resulting installation states agree. */
function compatible(yes: Remaining, no: Remaining): boolean {
    design();
}

/** [lld] For unlike states extend the arm that reached the join through the rest of its own normal continuation. Leave a finished arm untouched. Propagate completion to an outer guard. */
function finishArm(reading: Reading, frame: mut<Frame>, body: Block, join: StepRef | null, state: Remaining): Block {
    design();
}

/** [lld] Emit one action with the exact failure departure and return the prepared installation on success. An Install consumes that preparation. Only a destructive native take makes the destination vacant. */
function writeAction(
    reading: Reading,
    frame: mut<Frame>,
    step: Action,
    installation: Installation | null,
): Installation | null {
    design();
}

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Carry the resulting vacancy along both outgoing branches of a destructive take. A direct Install without an old end has no such vacancy. Discharge the installation before following its successor. Begin only at the StepRef supplied by the current entry or step. Never invent a step at position zero. */
export function writeStep(reading: Reading, frame: mut<Frame>, at: StepRef, installation: Installation | null): void {
    design();
}

/** [lld] Enter at start.index. OrderedEnd.activeFrom is Enter for all exits from scope entry, Point for every exit after the selected acquisition succeeds, or null for no certified interval. Leave a delegated root to its native finalizers or suspended close. Use the published suffix on each actual exit including acquisition failure. Never infer it from the declaration or a site. Read the condition from the entry sample before any changes, using the live flag only for an unsampled condition. Skip false ends with their before changes. Clear active duties before consuming them. Keep the last escaping failure through all remaining ends and use entry.onFailure. Use orderedEnd for suffixes, activation close and lexical finalizers alike. A failure of an end that passes unchanged to the caller marks Frame.raises, so that a body that gives a task turns it into the failure of that task. */
export function writeOrdered(
    reading: Reading,
    frame: mut<Frame>,
    entry: Entry,
    start: OrderedStart,
    installation: Installation | null,
): void {
    design();
}

/** [lld] Use the native handler binding for the active failure through cleanup and arrival. Nested handlers restore the enclosing error on exit. Pass the lexical error operand through depart to arrive. The shared payload identity may recur at a deeper handler and must never overwrite a lexical error name. Use the supplied payload for an authored raise outside a generated handler. */
export function onFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
): Handler {
    design();
}

/** [lld] Follow the selected normal edge in this context. Only the projected entry may change a guard. Apply this rule on returns, replacements and sequence fallthrough too. Record completed only, after following it. One native finalizer can have multiple completions of the same event. Use the supplied native groups with the current selector. Never count an unvisited group as handled. */
export function complete(reading: Reading, frame: mut<Frame>, point: Point): void {
    design();
}

/** [lld] Save the pending payload and destination. Pass the full departure to enterCleanup before applying any changes. Keep the enclosing context across a caught failure. */
export function depart(
    reading: Reading,
    frame: mut<Frame>,
    exit: Departure,
    installation: Installation | null,
    failure: ExpressionId | null,
): void {
    design();
}

/** [lld] Enter the named departure of a path outcome. */
export function follow(reading: Reading, frame: mut<Frame>, edge: Outcome | null): void {
    design();
}

/** [lld] Emit the selected outcome of each supplied native group exactly once under the active selector. Apply the representative row only inside its own arm and restore the outer context afterwards. Read Signal.outcome from that row and give Emission.handle the exact group. Use inGroup and an exhaustive last arm. An empty path needs no instructions. A completed resuming fallthrough performs cleanup only. Handle failure using the same caught value and keep the call outside this selection. */
export function groupTransfer(reading: Reading, frame: mut<Frame>, event: Event, outcome: GroupedOutcome): void {
    design();
}

/** [lld] Use the two evaluated native operands held for this entry. Move the supplied source into the selected destination at work.at even on the residual failed-end path. Consume this duty once. Use native assignment to initialize or reinitialize a tracked place. For a whole owned destination wrapped in Keep, use fill even after an end emptied the home with take. Use fillplace only for a vacant indirect place. */
/** [lld] Before direct installation consume the remaining empty optional when its original occupancy is true. A mixed start tests the sampled guard. An old end discharges the obligation on both exits. */
export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    design();
}

/** [lld] The handler of one failing outcome. It converts an error of Mojo only where the handler uses it. native is the place of a native call. */
export function caughtFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure | Event,
    installation: Installation | null,
    native: ExpressionId | null,
): Handler {
    design();
}

/** [lld] Writes a value into a place that is empty or whose old value has ended. No end and no order is decided here. */
export function assignPlace(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    design();
}

/** [lld] Is the first operation this entry's own install, with no guard, changes, samples or failure handler? When alone is required there may be no subsequent step or cleanup entry either. */
export function immediateInstall(reading: Reading, entry: Entry, alone: boolean): boolean {
    design();
}
