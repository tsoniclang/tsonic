/** [lld] For a result local before a protected expression prefer the proven input origins. When an aggregate still has unresolved slots use the unevaluated type of that exact expression. Only the assignment inside the protected body evaluates it. */
/** [lld] Keep a result separate from a destination whose storage is lent to that call. A returned loan of a retained parameter is loaded from its pointer before a concrete consumer chooses a view. */
/** [lld] Keep the declared type of the call in the result local, including a native generic class with its caller’s parameters. Use the callee’s direct result convention both on success and in a protected local. Expose a whole read by loading its pointer once. */
/** [lld] Build the protected block once. Reuse a multi-statement invocation directly. Introduce an assignment only when a single expression produces a result. */
import type { Invocation } from "@program/targets/control/bodies";
import type { PassingMode } from "@types/rows/type-rows";
import { Block } from "../../tree/block.js";
/** [lld] An invocation is a value expression, a statement block for a void operation, or no operation. Protect the entire invocation at the selected event. Only after success enter replacement cleanup. */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import type { Point } from "@core/bodies/structure";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Target } from "@program/targets/control/bodies";
import type { Event, Departure } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame, CatchBoundary } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import type { Reading } from "../frame/source.js";
import { Handler } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

/** [lld] Behind the `try`, run the rest of each exit under a test of the selector. `only` says that nothing else can follow, so the last exit needs no test. */
export function finishExits(reading: Reading, frame: mut<Frame>, boundary: CatchBoundary, only: boolean): void {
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

/** [lld] Materialize a pending return value before changing guards or entering any cleanup that can observe or release its operands. A direct return without intervening work needs no temporary. Fill an allocated pending home before leaving the source suite. Never shadow it with an alias to a local in that suite. A pending owned return crossing cleanup needs the declared result type. In particular, None awaiting return as Optional must never become an inferred NoneType moved with a transfer operator. Commit the selected result Install before Leave, after materializing its payload. This can arm a pending end even when the installation has no release work. Record the supplied left or completed edge at the actual departure. Read leave directly on the exiting statement. For ReturnValue use its install, if present, after preparing the pending result and before departure. Do not scan earlier phases. When an error leaves a single lexical finalizer and replaces different pending results, prepare its new payload once and dispatch the supplied signal by native group. A return, break or continue cannot leave the finalizer. A direct expression cannot remain deferred past those displaced ends. */
export function leaving(reading: Reading, frame: mut<Frame>, leave: Leave): boolean {
    design();
}

/** [lld] The selected external function raises an error of Mojo and not the Failure of the program. */
export function raisesNative(link: Link, target: Target): boolean {
    design();
}

/** [lld] Retain the success value across the handler for this call only. Use CallSignature.content on direct and slot calls, the callable result binding on indirect calls and the shared projection for a machine operation. The latter carries its carrier type, which is not a callable signature. Leave successful completion to writeCall or its saved use, where the target binding is available. After evaluating the direct call, enter every supplied replacement once even when the call cannot fail. Hold a result across this work. Clear the detachment after the selected entry. A failed end uses its own handler. Record failed at native propagation or explicit protection, and replacement independently at entryBlock. Clearing with no direct failure still owes replacement. When the machine call embodies an earlier bounds check, its check event owns the corresponding failure. Use the checked point, never the existence of a replacement, for this branch. For a typed indirect result consume the selected result access via the shared read, mutable or owned passing witness. Construct no passing facts in the target. Call.bounds names the check performed by the machine operation. Take that event directly for its failure and completion while retaining the distinct invocation event. Never search neighboring events. If the failed outcome has different groups, protect one call and dispatch the caught failure by its selected context. The first row alone cannot determine the fate of another waiting owner. A variable that holds a read across a handler names the owners of the loan from the origins of the call signature. */
export function callResult(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    operation: ExpressionId | Block | null,
    fails: boolean,
): ExpressionId | null {
    design();
}

/** [lld] Emit the supplied bound or fault policy at its event. For a MeasuredLength, use the evaluated base once at length.at. Save its count into length.binding and supply that same length to the host or device. A Proven bound needs no measurement. Account for failed at the emitted or policy-controlled check. */
export function checkAt(reading: Reading, frame: mut<Frame>, point: Point, base: ExpressionId): ExpressionId | null {
    design();
}

/** [lld] Declare a needed signal locally before the loop. After the loop and its native finalizers, forward a selected crossing to the next enclosing loop before local onBreak work. Do not replay the departure or create a new target. */
export function finishLoop(frame: mut<Frame>): void {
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

/** [lld] How the result of a call arrives: as a value, a loan or a change. */
export function givenMode(reading: Reading, call: Invocation): PassingMode {
    design();
}
