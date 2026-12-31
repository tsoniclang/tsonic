import type { Block } from "../../tree/block.js";
import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Point, StatementRef } from "@core/bodies/structure";
import {
    type Event,
    type Outcome,
    type Departure,
    type Pending,
    type Arrival,
    FinalizeAt,
    type Use,
    MeasuredLength,
    ReturnResult,
    Finish,
} from "@program/targets/control/events";
import type { Signal, Target } from "@program/targets/control/bodies";
import type { ExpressionId } from "../frame/expression.js";
import { type Frame, type CatchBoundary, LoopBoundary } from "../frame/frame.js";
import { Handler, If, Assign, Return } from "../../tree/statement.js";
import { Id } from "@base/identity/id";
import type { Installation } from "../statements/stores.js";
import type { Reading } from "../frame/source.js";
import { type ImplicitlyCopyable, type mut, type uint32, is } from "@platform/core";
import type { Link } from "../frame/link.js";
import type { Type } from "../../tree/type.js";
import { handled } from "../frame/signals.js";
import { inGroup, preserve } from "../values/guard.js";
import { projection } from "@core/operations/machine";
import { Call } from "@core/bodies/expressions";
import { CallSignature } from "@core/storage/signature";
import { PassOn } from "@program/targets/control/cleanup";
import { entryBlock, enterCleanup } from "../cleanup/entries.js";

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

/** [lld] Whether an exit of the protected body `[inner, end)` has an end outside of it that can fail. Only then does the `try` need a CatchBoundary. */
export function crossesHandler(reading: Reading, inner: uint32, end: uint32): boolean {
    design();
}

/** [lld] Behind the `try`, run the rest of each exit under a test of the selector. `only` says that nothing else can follow, so the last exit needs no test. */
export function finishExits(reading: Reading, frame: mut<Frame>, boundary: CatchBoundary, only: boolean): void {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. For ReturnResult arriving at FinalizeAt with a pendingReturn destination, assign the surviving scalar there instead of emitting an early native return. An installation already executed cannot recur here. Use the same native forwarding operation after a nested protected suite. Give a matching FinalizeAt to preserve before performing the eventual return, raise or loop jump. Take the held result or failure at its final destination. An intermediate finalizer retains its payload. */
export function arrive(
    reading: Reading,
    frame: mut<Frame>,
    arrival: Arrival,
    pending: Pending,
    failure: ExpressionId | null,
): void {
    design();
}

/** [lld] Enter the named departure of a path outcome. */
export function follow(reading: Reading, frame: mut<Frame>, edge: Outcome | null): void {
    design();
}

/** [lld] Follow the selected normal edge in this context. Only the projected entry may change a guard. Apply this rule on returns, replacements and sequence fallthrough too. Record completed only, after following it. One native finalizer can have multiple completions of the same event. Use the supplied native groups with the current selector. Never count an unvisited group as handled. */
export function complete(reading: Reading, frame: mut<Frame>, point: Point): void {
    design();
}

/** [lld] What a statement leaves with: the point where it leaves, the installation of its result, the value, and whether the value is a constant of the source. A constant needs no variable of its own in front of the ends. */
export class Leave implements ImplicitlyCopyable {
    readonly point: Point;
    readonly install: Point | null;
    readonly value: ExpressionId | null;
    readonly constant: boolean;
    constructor(point: Point, install: Point | null, value: ExpressionId | null, constant: boolean) {
        design();
    }
}

/** [lld] Materialize a pending return value before changing guards or entering any cleanup that can observe or release its operands. A direct return without intervening work needs no temporary. Fill an allocated pending home before leaving the source suite. Never shadow it with an alias to a local in that suite. A pending owned return crossing cleanup needs the declared result type. In particular, None awaiting return as Optional must never become an inferred NoneType moved with a transfer operator. Commit the selected result Install before Leave, after materializing its payload. This can arm a pending end even when the installation has no release work. Record the supplied left or completed edge at the actual departure. Read leave directly on the exiting statement. For ReturnValue use its install, if present, after preparing the pending result and before departure. Do not scan earlier phases. When an abrupt exit displaces different pending results in a single lexical finalizer, prepare its new payload and installation once, then dispatch the supplied signal by native group. A direct expression cannot remain deferred past those displaced ends. */
export function leaving(reading: Reading, frame: mut<Frame>, leave: Leave): boolean {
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

/** [lld] The selected external function raises an error of Mojo and not the Failure of the program. */
export function raisesNative(link: Link, target: Target): boolean {
    design();
}

/** [lld] Write the call of a function that raises an error of Mojo in a `try` of its own, whose handler raises the Failure of the program with the place of the call. The result is a new name. Null for a call without a result. */
export function translated(
    frame: mut<Frame>,
    form: Id<Type> | null,
    call: ExpressionId,
    place: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] Retain the success value across the handler for this call only. Use CallSignature.content on direct and slot calls, the callable result binding on indirect calls and the shared projection for a machine operation. The latter carries its carrier type, which is not a callable signature. Leave successful completion to writeCall or its saved use, where the target binding is available. After evaluating the direct call, enter every supplied replacement once even when the call cannot fail. Hold a result across this work. Clear the detachment after the selected entry. A failed end uses its own handler. Record failed at native propagation or explicit protection, and replacement independently at entryBlock. Clearing with no direct failure still owes replacement. When the machine call embodies an earlier bounds check, its check event owns the corresponding failure. Use the checked point, never the existence of a replacement, for this branch. For a typed indirect result consume the selected result access via the shared read, mutable or owned passing witness. Construct no passing facts in the target. Call.bounds names the check performed by the machine operation. Take that event directly for its failure and completion while retaining the distinct invocation event. Never search neighboring events. If the failed outcome has different groups, protect one call and dispatch the caught failure by its selected context. The first row alone cannot determine the fate of another waiting owner. */
export function callResult(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    value: ExpressionId | null,
    fails: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Emit the supplied bound or fault policy at its event. For a MeasuredLength, use the evaluated base once at length.at. Save its count into length.binding and supply that same length to the host or device. A Proven bound needs no measurement. Account for failed at the emitted or policy-controlled check. */
export function checkAt(reading: Reading, frame: mut<Frame>, point: Point, base: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Delegate PassOn and native handlers directly. For other transfers use Cleanup.first on the selected key. Only arrival or a terminal ordered end already covered by the enclosing native protection needs no local instructions. An explicit finalizer route must receive its context even on an otherwise empty transfer. A pending native selector must be assigned on the matching failure edge, even if the edge has no earlier cleanup. Keep the edge explicit while a surrounding selector can be reached via Waiting.resume. */
export function passThrough(reading: Reading, frame: Frame, departure: Departure): boolean {
    design();
}

/** [lld] HLD 03 Jumps across loops. Start one lexical boundary for each native loop and traversal. Keep its statements together while emitting the body. */
export function openLoop(frame: mut<Frame>, loop: StatementRef): void {
    design();
}

/** [lld] Once the selected departure has run, issue an ordinary jump at its own loop. Otherwise set the current boundary’s signal and break the innermost native loop. A local superseding jump clears an outstanding crossing. */
export function loopJump(frame: mut<Frame>, loop: StatementRef, again: boolean): void {
    design();
}

/** [lld] Declare a needed signal locally before the loop. After the loop and its native finalizers, forward a selected crossing to the next enclosing loop before local onBreak work. Do not replay the departure or create a new target. */
export function finishLoop(frame: mut<Frame>): void {
    design();
}

/** [lld] Assign the already selected scalar and leave its single-pass native boundary if present. Outside a delayed return, emit the native return. */
export function returnScalar(frame: mut<Frame>, value: ExpressionId): void {
    design();
}

/** [lld] Emit a faulting scalar operation, conversion, update or pattern check. Preserve the successful value when a catch must follow the supplied failure departure. A null type means the operation produces no value. Return the original expression for native propagation. */
export function checkedOperation(
    reading: Reading,
    frame: mut<Frame>,
    event: Event,
    value: ExpressionId,
    type: TypeId | null,
): ExpressionId {
    design();
}

/** [lld] One outcome that several native routes share. `resumes` says that its path enters the cleanup of the body that waited. */
export class GroupedOutcome implements ImplicitlyCopyable {
    readonly signal: Signal;
    readonly failure: ExpressionId | null;
    readonly resumes: boolean;
    constructor(signal: Signal, failure: ExpressionId | null, resumes: boolean) {
        design();
    }
}

/** [lld] Emit the selected outcome of each supplied native group exactly once under the active selector. Apply the representative row only inside its own arm and restore the outer context afterwards. Read Signal.outcome from that row and give Emission.handle the exact group. Use inGroup and an exhaustive last arm. An empty path needs no instructions. A completed resuming fallthrough performs cleanup only. Handle failure using the same caught value and keep the call outside this selection. */
export function groupTransfer(reading: Reading, frame: mut<Frame>, event: Event, outcome: GroupedOutcome): void {
    design();
}

/** [lld] Split.begin is the splitting operation. When its selected failure outcome is live, check the supplied position inclusively against the source length with splitcheck through checkedOperation. Keep the original site and the original failure route. Account for an impossible failure and complete the event before either half. */
export function checkSplit(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    base: ExpressionId,
    at: ExpressionId,
): void {
    design();
}

/** [lld] The caught error as the Failure of the program. */
function caughtFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure | Event,
    installation: Installation | null,
    native: ExpressionId | null,
): Handler {
    design();
}

/** [lld] Assign one signal per distinct selected destination and jump kind. Reuse that signal for every such edge crossing this same boundary. */
function signalFor(boundary: mut<LoopBoundary>, loop: StatementRef, again: boolean): uint32 {
    design();
}

/** [lld] A lexical finalizer with an active native selector can need several different transfers at an interior event. Read Cleanup.nativeGroups only on a multirow event. Use a single selected row in a separately written suspension context. */
function grouped(reading: Reading, frame: Frame, event: Event): boolean {
    design();
}

/** [lld] Protect one failing operation when its departure needs native instructions or has different native groups. The handler forwards the actual exception once to the active row. Apply equally to calls, bounds and checked scalar operations. The caught error gets a name only if the handler reads it. With `native` the call raises an error of Mojo, and the handler first makes the Failure of the program from it with this place. */
function failureHandler(
    reading: Reading,
    frame: mut<Frame>,
    event: Event,
    departure: Departure,
    native: ExpressionId | null,
): Handler {
    design();
}

/** [lld] Write a call whose Mojo type can raise and whose plan has proved that this one does not, in a function that does not raise. The result gets a name before the `try`. Null for a call without a result. */
export function unraised(frame: mut<Frame>, form: Id<Type> | null, value: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Protect code that Mojo lets raise and that the plan has proved not to: `except: unreached()`. */
export function protectProved(frame: mut<Frame>, code: Block): void {
    design();
}
