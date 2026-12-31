import { joinParts } from "../slots/split.js";
import { type TypeId, ownedPassing, readPassing, mutablePassing } from "@types/rows/type-rows";
import { valueType, contentType } from "../types/typing.js";
import { type Point, ExpressionRef, type StatementRef } from "@core/bodies/structure";
import {
    Impossible,
    FinalizeAt,
    type Suspension,
    type Use,
    MeasuredLength,
    TestOnly,
    EntryKey,
    type Event,
    Outcomes,
    AlwaysCheck,
    BoundCheck,
    BreakTo,
    Closing,
    ContinueAt,
    Path,
    Raise,
    ReturnResult,
    type Outcome,
    type Departure,
    type Pending,
    type Arrival,
    Finish,
} from "@program/targets/control/events";
import { failing, handled, disposition } from "../frame/signals.js";
import {
    Callable,
    ConstructorBody,
    type Form,
    signalCompleted,
    signalFailed,
    signalLeft,
    signalReplacement,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
    type Signal,
    type Target,
    type Invocation,
    Task,
    Device,
} from "@program/targets/control/bodies";
import { method0, integer, binary, reference, take, type ExpressionId } from "../frame/expression.js";
import type { Block } from "../../tree/block.js";
import { inGroup, preserve } from "../values/guard.js";
import { typedInput } from "../values/union.js";
import {
    ActiveRow,
    LoopBoundary,
    Crossing,
    heldAs,
    exposed,
    holding,
    type Frame,
    type CatchBoundary,
    DeferredExit,
    type ReturnSlot,
} from "../frame/frame.js";
import { appendRow, editRow, popRow, rowAt, rowCount } from "@platform/list";
import {
    If,
    Inferred,
    Assign,
    Evaluate,
    Handler,
    Protect,
    Return,
    Raise as Throw,
    type Statement,
    Stop,
    Variable,
    While,
    jumpBreak,
    jumpContinue,
} from "../../tree/statement.js";
import { operatorEqual } from "../../tree/operator.js";
import { projection, MachineTarget } from "@core/operations/machine";
import { type ExpressionKind, Call } from "@core/bodies/expressions";
import { CallSignature } from "@core/storage/signature";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { OrderedStart, EnterCleanup, PassOn, Handler as NativeHandler } from "@program/targets/control/cleanup";
import { eagerAnswer, finishStep } from "../suspension/resume.js";
import { counted } from "../adapters/view.js";
import { reserveHome, save, settle } from "../expressions/places.js";
import type { Installation } from "../statements/stores.js";
import { followed, movedOut } from "../slots/moved.js";
import type { Reading } from "../frame/source.js";
import type { Fault } from "@types/domains/operators";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { deviceBound } from "../adapters/checks.js";
import { needsFrame } from "../../selection/frames.js";
import { kindVoid, kindNever } from "@types/domains/domains";
import { runtimeCheckindex, runtimeSplitcheck, runtimeFromnative } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { runtimeCall3, runtimeCall2 } from "../adapters/apply.js";
import { checkedValue } from "../cleanup/ends.js";
import { entryBlock, enterCleanup } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import type { Link } from "../frame/link.js";
import type { Type } from "../../tree/type.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { signals } from "../frame/ends.js";
import { directCallee } from "../expressions/calls.js";

export function depart(
    reading: Reading,
    frame: mut<Frame>,
    exit: Departure,
    installation: Installation | null,
    failure: ExpressionId | null,
): void {
    const outer = frame.context;
    const rest = failure === null ? outside(reading, frame, exit) : null;
    enterCleanup(reading, frame, exit, installation, rest);
    if (rest !== null) {
        frame.context = outer;
        defer(frame, new DeferredExit(rest, exit.pending, exit.arrival, outer));
        return;
    }
    if (is<Raise>(exit.pending.reason) && is<Finish>(exit.arrival)) {
        frame.raises = true;
    }
    arrive(reading, frame, exit.arrival, exit.pending, failure);
    frame.context = outer;
}

// The first release of an exit that stands outside of the native handler around it and can fail.
function outside(reading: Reading, frame: Frame, exit: Departure): EntryKey | null {
    const failure = rowAt(reading.cleanup.entries, exit.entry.position).failure;
    return beyond(reading, frame, is<EnterCleanup>(failure) ? failure.entry : exit.entry);
}

function beyond(reading: Reading, frame: Frame, start: EntryKey): EntryKey | null {
    const count = rowCount(frame.catching);
    if (count === 0) {
        return null;
    }
    const inner = rowAt(frame.catching, count - 1).inner;
    let next = reading.cleanup.first(start);
    while (is<EntryKey>(next)) {
        const entry = rowAt(reading.cleanup.entries, next.position);
        const scope = entry.scope;
        if (scope !== null && scope.position < inner && entry.onFailure !== null) {
            return next;
        }
        next = entry.success;
    }
    return null;
}

function defer(frame: mut<Frame>, exit: DeferredExit): void {
    const last = rowCount(frame.catching) - 1;
    let boundary: mut<CatchBoundary> = editRow(frame.catching, last);
    appendRow(boundary.exits, exit);
    const position = rowCount(boundary.exits);
    const selector = boundary.selector;
    const loop = boundary.loop;
    const number = integer(frame.link.tree, position);
    frame.statement(new Assign(selector, number));
    loopJump(frame, loop, false);
}

// Whether an exit of the protected body `[inner, end)` has a failing release outside of it.
export function crossesHandler(reading: Reading, inner: uint32, end: uint32): boolean {
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.entries); i += 1) {
        const start = rowAt(reading.cleanup.entries, i);
        const scope = start.scope;
        if (scope === null || scope.position < inner || scope.position >= end) {
            continue;
        }
        let next = start.success;
        while (is<EntryKey>(next)) {
            const entry = rowAt(reading.cleanup.entries, next.position);
            const outer = entry.scope;
            if (outer !== null && outer.position < inner && entry.onFailure !== null) {
                return true;
            }
            next = entry.success;
        }
    }
    return false;
}

// Runs the rest of each exit that left the `try` of this boundary.
export function finishExits(reading: Reading, frame: mut<Frame>, boundary: CatchBoundary, only: boolean): void {
    const outer = frame.context;
    const count = rowCount(boundary.exits);
    for (let i: uint32 = 0; i < count; i += 1) {
        const exit = rowAt(boundary.exits, i);
        const single = only && i + 1 === count;
        const number = integer(frame.link.tree, i + 1);
        const test = binary(frame.link.tree, operatorEqual, boundary.selector, number);
        if (!single) {
            frame.begin();
        }
        frame.context = exit.context;
        const rest = beyond(reading, frame, exit.entry);
        entryBlock(reading, frame, exit.entry, null, rest);
        if (rest === null) {
            arrive(reading, frame, exit.arrival, exit.pending, null);
        } else {
            defer(frame, new DeferredExit(rest, exit.pending, exit.arrival, exit.context));
        }
        frame.context = outer;
        if (!single) {
            const body = frame.end();
            frame.statement(new If(test, body, null));
        }
    }
}

export function arrive(
    reading: Reading,
    frame: mut<Frame>,
    arrival: Arrival,
    pending: Pending,
    failure: ExpressionId | null,
): void {
    if (is<FinalizeAt>(arrival) && preserve(reading, frame, arrival, pending, failure)) {
        return;
    }
    const reason = pending.reason;
    const payload = pending.payload;
    if (is<ReturnResult>(reason)) {
        const form: borrow<Form> = reading.body.form;
        // A constructor of Mojo writes into `self`, and its return names nothing.
        if (payload === null || (is<ConstructorBody>(form) && form.receiver.position === payload.position)) {
            const slot = frame.pendingReturn;
            if (slot !== null && slot.value === null && is<FinalizeAt>(arrival)) {
                leaveSlot(frame, slot);
            } else if (needsFrame(reading.body)) {
                finishStep(frame, null, false);
            } else if (is<Task>(reading.body.form)) {
                const answer = eagerAnswer(frame, null, false);
                frame.statement(new Return(answer));
            } else {
                joinParts(reading, frame);
                frame.statement(new Return(null));
            }
            return;
        }
        const value = frame.local(payload);
        const type = reading.body.binding(payload).type;
        let given = value;
        if (pending.mode.owned() && frame.kept(payload)) {
            const home = frame.home(payload);
            given = method0(frame.link.tree, home, "take");
        } else if (pending.mode.owned() && followed(frame.link.tree, value)) {
            given = movedOut(frame.link, type, value);
        }
        const slot = frame.pendingReturn;
        if (slot !== null && slot.value === null && is<FinalizeAt>(arrival)) {
            frame.statement(new Evaluate(given, false));
            leaveSlot(frame, slot);
        } else if (slot !== null && is<FinalizeAt>(arrival)) {
            returnScalar(frame, given);
        } else if (needsFrame(reading.body)) {
            finishStep(frame, given, false);
        } else if (is<Task>(reading.body.form)) {
            const answer = eagerAnswer(frame, given, false);
            frame.statement(new Return(answer));
        } else {
            frame.statement(new Return(given));
        }
    } else if (is<Raise>(reason)) {
        // Only the current native handler owns the implicit exception.
        // A nested cleanup can reuse the logical payload with another name.
        let error = failure;
        if (failure === null && payload !== null) {
            if (frame.kept(payload)) {
                const home = frame.home(payload);
                error = method0(frame.link.tree, home, "take");
            } else {
                error = frame.local(payload);
            }
        }
        if (error === null) {
            throw new Error("Missing pending failure");
        }
        if (failure !== null) {
            frame.failureRead = true;
        }
        const value = followed(frame.link.tree, error) ? take(frame.link.tree, error) : error;
        frame.loud += 1;
        frame.statement(new Throw(value));
    } else if (is<BreakTo>(reason)) {
        loopJump(frame, reason.loop, false);
    } else if (is<ContinueAt>(reason)) {
        loopJump(frame, reason.loop, true);
    } else if (is<Closing>(reason)) {
        if (needsFrame(reading.body)) {
            finishStep(frame, null, true);
        } else {
            frame.statement(new Return(null));
        }
    }
}

export function follow(reading: Reading, frame: mut<Frame>, edge: Outcome | null): void {
    if (edge !== null && is<Path>(edge)) {
        depart(reading, frame, edge.transfer, null, null);
    }
}

export function complete(reading: Reading, frame: mut<Frame>, point: Point): void {
    const event = eventAt(reading.body, point);
    if (!event.reachable) {
        return;
    }
    const edges = outcomesAt(event, frame.contextAt(event));
    if (edges.completed !== null && grouped(reading, frame, event)) {
        groupTransfer(reading, frame, event, new GroupedOutcome(signalCompleted, null, event.resumesWaiting));
        return;
    }
    follow(reading, frame, edges.completed);
    if (edges.completed !== null) {
        handled(reading, frame, event, signalCompleted, disposition(edges.completed));
    }
}

export class Leave implements ImplicitlyCopyable {
    readonly point: Point;
    readonly install: Point | null;
    readonly value: ExpressionId | null;
    readonly constant: boolean;

    constructor(point: Point, install: Point | null, value: ExpressionId | null, constant: boolean) {
        this.point = point;
        this.install = install;
        this.value = value;
        this.constant = constant;
    }
}

export function leaving(reading: Reading, frame: mut<Frame>, leave: Leave): boolean {
    const value = leave.value;
    const installation = leave.install;
    const event = eventAt(reading.body, leave.point);
    if (!event.reachable) {
        return true;
    }
    const answers = outcomesAt(event, frame.contextAt(event));
    const transfer: borrow<Outcome | null> = answers.left === null ? answers.completed : answers.left;
    const signal = answers.left === null ? signalCompleted : signalLeft;
    const many = transfer !== null && is<Path>(transfer) && grouped(reading, frame, event);
    if (transfer !== null && !many) {
        handled(reading, frame, event, signal, disposition(transfer));
    }
    if (transfer !== null && is<Path>(transfer)) {
        const payload = transfer.transfer.pending.payload;
        const alias: uint32 = payload === null ? 0 : frame.alias(payload);
        if (payload !== null && value !== null) {
            const defers = !many && outside(reading, frame, transfer.transfer) !== null;
            if (defers) {
                reserveHome(frame, payload);
            }
            const direct = !many && !defers && passThrough(reading, frame, transfer.transfer);
            const kept = frame.kept(payload);
            const stored = kept || rowAt(frame.storage, payload.position).field !== null;
            if ((frame.route !== null && stored) || (!direct && kept)) {
                settle(reading, frame, payload, value);
            } else {
                const mode = transfer.transfer.pending.mode;
                if (direct || leave.constant) {
                    frame.bind(payload, value);
                } else if (mode.owned()) {
                    const name = frame.link.tree.bindings.add(new Binding(null));
                    const form = contentType(frame.link, reading.body.binding(payload).type, mode);
                    frame.statement(new Variable(name, form, value));
                    const held = reference(frame.link.tree, name);
                    frame.bind(payload, held);
                } else {
                    const held = frame.temporary(value, true);
                    frame.bind(payload, held);
                }
            }
        }
        if (installation !== null) {
            complete(reading, frame, installation);
        }
        if (many) {
            const resumes = answers.left === null && event.resumesWaiting;
            groupTransfer(reading, frame, event, new GroupedOutcome(signal, null, resumes));
        } else {
            depart(reading, frame, transfer.transfer, null, null);
        }
        if (payload !== null) {
            frame.restore(payload, alias);
        }
        return true;
    }
    if (installation !== null) {
        complete(reading, frame, installation);
    }
    return false;
}

export function onFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure,
    installation: Installation | null,
): Handler {
    return caughtFailure(reading, frame, departure, installation, null);
}

// An error of Mojo becomes the Failure of the program where the handler uses it, with the place of the call. A handler that
// does not use its error has no name for it.
function caughtFailure(
    reading: Reading,
    frame: mut<Frame>,
    departure: Departure | Event,
    installation: Installation | null,
    native: ExpressionId | null,
): Handler {
    frame.loud += 1;
    const name = frame.link.tree.bindings.add(new Binding(native === null ? "failure" : "error"));
    let failure = reference(frame.link.tree, name);
    if (native !== null) {
        const moved = take(frame.link.tree, failure);
        failure = runtimeCall2(frame.link, runtimeFromnative, moved, native);
    }
    const outer = frame.failureRead;
    frame.failureRead = false;
    frame.begin();
    if (is<Departure>(departure)) {
        depart(reading, frame, departure, installation, failure);
    } else {
        groupTransfer(reading, frame, departure, new GroupedOutcome(signalFailed, failure, false));
    }
    const recovery = frame.end();
    const read = frame.failureRead;
    frame.failureRead = outer;
    return new Handler(read ? name : null, recovery);
}

// The function raises an error of Mojo and not the Failure of the program.
export function raisesNative(link: Link, target: Target): boolean {
    return is<Id<ExternalKey>>(target) && link.names.functions.translates(target);
}

// The call of a function that raises an error of Mojo. The error leaves it as the Failure of the program.
export function translated(
    frame: mut<Frame>,
    form: Id<Type> | null,
    call: ExpressionId,
    place: ExpressionId,
): ExpressionId | null {
    let result: ExpressionId | null = null;
    frame.begin();
    if (form === null) {
        frame.statement(new Evaluate(call, true));
    }
    let body = frame.end();
    if (form !== null) {
        const name = frame.link.tree.bindings.add(new Binding(null));
        frame.statement(new Variable(name, form, null));
        const target = reference(frame.link.tree, name);
        frame.begin();
        frame.statement(new Assign(target, call));
        body = frame.end();
        result = target;
    }
    const error = frame.link.tree.bindings.add(new Binding("error"));
    const given = reference(frame.link.tree, error);
    const moved = take(frame.link.tree, given);
    const failure = runtimeCall2(frame.link, runtimeFromnative, moved, place);
    frame.begin();
    frame.statement(new Throw(failure));
    const handling = frame.end();
    frame.statement(new Protect(body, new Handler(error, handling), null));
    return result;
}

// Whether Mojo asks for the end of an owner of this body on every way that it sees.
function holdsPlanned(frame: Frame): boolean {
    for (let i: uint32 = 0; i < rowCount(frame.storage); i += 1) {
        const home = rowAt(frame.storage, i);
        if (home.explicitEnd && !home.guarded) {
            return true;
        }
    }
    return false;
}

// Whether the callee is an arrow that is called by its name and whose function has no `raises`.
function quietArrow(reading: Reading, frame: Frame, call: Call<Use, Invocation>): boolean {
    const arrow = directCallee(reading, frame, call);
    return arrow !== null && !frame.link.layout.selected.facts.failures.body(frame.link.layout.bodies.closure(arrow));
}

// The type of a function value says that a call can fail, and the plan has proved that this one does not. Mojo knows the type
// alone, so a function that does not raise catches what cannot come.
function provedCall(reading: Reading, frame: Frame, call: Call<Use, Invocation>, failure: Outcome | null): boolean {
    const callee: borrow<Use | null> = call.callee;
    const target: borrow<Target> = call.target.target;
    // A direct arrow is its native function, which says itself whether it raises.
    if (callee === null || !is<Callable>(target) || quietArrow(reading, frame, call)) {
        return false;
    }
    if (reading.body.signature.fails && !holdsPlanned(frame)) {
        return false;
    }
    const type = reading.body.expression(callee.expression).type;
    const possible = failure !== null && !is<Impossible>(failure);
    return !possible && frame.link.layout.selected.facts.failures.value(type);
}

// try: t_1 = call() except: unreached()
export function unraised(frame: mut<Frame>, form: Id<Type> | null, value: ExpressionId): ExpressionId | null {
    let result: ExpressionId | null = null;
    if (form !== null) {
        const name = frame.link.tree.bindings.add(new Binding(null));
        frame.statement(new Variable(name, form, null));
        result = reference(frame.link.tree, name);
    }
    frame.begin();
    if (result === null) {
        frame.statement(new Evaluate(value, true));
    } else {
        frame.statement(new Assign(result, value));
    }
    const code = frame.end();
    protectProved(frame, code);
    return result;
}

export function protectProved(frame: mut<Frame>, code: Block): void {
    frame.begin();
    frame.unreached();
    const handler = frame.end();
    frame.statement(new Protect(code, new Handler(null, handler), null));
}

function callStatement(call: ExpressionId, stops: boolean): Statement {
    if (stops) {
        return new Stop(call);
    }
    return new Evaluate(call, true);
}

export function callResult(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    value: ExpressionId | null,
    fails: boolean,
): ExpressionId | null {
    const node = point.node;
    if (!is<ExpressionRef>(node)) {
        throw new Error("Call event outside expression");
    }
    const expression = reading.body.expression(node);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    if (!is<Call<Use, Invocation>>(call)) {
        throw new Error("Missing call at its invocation");
    }
    const signature = call.target.signature;
    // One instance of a generic function can give less than the type of its caller names.
    const type = is<CallSignature>(signature) ? signature.result : expression.type;
    const target: borrow<Target> = call.target.target;
    let mode = ownedPassing;
    if (is<MachineTarget>(target)) {
        mode = projection(target) ?? ownedPassing;
    } else if (is<CallSignature>(signature)) {
        mode = signature.content;
    } else {
        const access = reading.program.types.resultBinding(signature).access;
        mode = access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
    }
    const held = heldAs(frame.link, type, mode);
    const kind = frame.link.program.types.kind(type);
    const returns = !kind.same(kindVoid) && !kind.same(kindNever);
    // The author of a native function chooses its Mojo result, so only our own functions give `Never`.
    const stops = kind.same(kindNever) && !is<Id<ExternalKey>>(target);
    const event = eventAt(reading.body, point);
    const outcomes = outcomesAt(event, frame.contextAt(event));
    const failure: borrow<Outcome | null> = outcomes.failed;
    // A device operation is no function of the links, and it raises nothing on the host.
    const device = is<Device>(call.target.domain);
    const native =
        failure !== null && !device && raisesNative(frame.link, target) ? frame.link.place(event.site) : null;
    let result = value;
    // The native function has no `raises`, so nothing around the call can catch its error.
    const silent = device || (is<Id<ExternalKey>>(target) && !frame.link.names.functions.raises(target));
    const quiet = silent || quietArrow(reading, frame, call);
    // Whether the result already has a local of its own.
    let named = false;
    if (value !== null && (is<MachineTarget>(target) || is<Id<ExternalKey>>(target))) {
        result = holding(frame.link, value, held);
    }
    if (
        fails &&
        !quiet &&
        failure !== null &&
        is<Path>(failure) &&
        (grouped(reading, frame, event) || !passThrough(reading, frame, failure.transfer)) &&
        result !== null
    ) {
        const actual = result;
        const name = frame.link.tree.bindings.add(new Binding(null));
        if (returns) {
            const form = contentType(frame.link, type, mode);
            frame.statement(new Variable(name, form, null));
            result = reference(frame.link.tree, name);
            named = true;
        } else {
            result = null;
        }
        frame.begin();
        if (result === null) {
            frame.statement(callStatement(actual, stops));
        } else {
            frame.statement(new Assign(result, actual));
        }
        const nativeCall = frame.end();
        const handler = failureHandler(reading, frame, event, failure.transfer, native);
        frame.statement(new Protect(nativeCall, handler, null));
    } else {
        if (failure !== null) {
            const loud = frame.loud;
            const raises = frame.raises;
            failing(reading, frame, event, is<Impossible>(failure) ? impossibleSignal : nativeSignal);
            if (quiet) {
                frame.loud = loud;
                frame.raises = raises;
            }
        }
        if (result !== null && provedCall(reading, frame, call, failure)) {
            const form = returns ? contentType(frame.link, type, mode) : null;
            result = unraised(frame, form, result);
            named = returns;
        } else if (native !== null && value !== null) {
            const form = returns ? contentType(frame.link, type, mode) : null;
            result = translated(frame, form, result ?? value, native);
            named = returns;
        } else if (!returns && value !== null) {
            frame.statement(callStatement(value, stops));
            result = null;
        }
    }
    const replacement = outcomes.replacement;
    if (
        result !== null &&
        !named &&
        (replacement !== null ||
            (outcomes.completed !== null &&
                is<Path>(outcomes.completed) &&
                !passThrough(reading, frame, outcomes.completed.transfer)))
    ) {
        result = frame.temporary(result, false);
    }
    if (replacement !== null) {
        entryBlock(reading, frame, replacement, null, null);
        handled(reading, frame, event, signalReplacement, writtenSignal);
        frame.removed = null;
    }
    if (result === null) {
        return null;
    }
    const given = exposed(frame.link, result, held);
    return type.same(expression.type) ? given : typedInput(frame, type, expression.type, mode.owned(), given);
}

export function checkAt(reading: Reading, frame: mut<Frame>, point: Point, base: ExpressionId): ExpressionId | null {
    const event = eventAt(reading.body, point);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    let explicit = false;
    if (
        check !== null &&
        is<BoundCheck>(check) &&
        (is<AlwaysCheck>(check.policy) || (frame.link.test && is<TestOnly>(check.policy)))
    ) {
        let length: ExpressionId;
        if (is<MeasuredLength>(check.length)) {
            const measurement = counted(frame.link, base);
            length = save(reading, frame, check.length.binding, measurement);
            complete(reading, frame, check.length.at);
        } else {
            length = checkedValue(reading, frame, check.length);
        }
        if (frame.link.inDevice()) {
            const test = deviceBound(reading, frame, check, event.site, length);
            if (failed !== null) {
                failing(reading, frame, event, disposition(failed));
            }
            complete(reading, frame, point);
            return test;
        }
        const index = checkedValue(reading, frame, check.index);
        const place = frame.link.place(event.site);
        const checkValue = runtimeCall3(
            frame.link,
            check.inclusive ? runtimeSplitcheck : runtimeCheckindex,
            index,
            length,
            place,
        );
        if (
            failed !== null &&
            is<Path>(failed) &&
            (grouped(reading, frame, event) || !passThrough(reading, frame, failed.transfer))
        ) {
            frame.begin();
            frame.statement(new Evaluate(checkValue, true));
            const body = frame.end();
            const handler = failureHandler(reading, frame, event, failed.transfer, null);
            frame.statement(new Protect(body, handler, null));
            explicit = true;
        } else {
            frame.statement(new Evaluate(checkValue, true));
        }
    }
    if (failed !== null && !explicit) {
        failing(reading, frame, event, is<Impossible>(failed) ? impossibleSignal : nativeSignal);
    }
    complete(reading, frame, point);
    return null;
}

export function passThrough(reading: Reading, frame: Frame, departure: Departure): boolean {
    const destination = departure.arrival;
    const route = frame.route;
    if (
        is<FinalizeAt>(destination) &&
        (rowCount(frame.nativeRoutes) !== 0 || (route !== null && route.target.position === destination.body.position))
    ) {
        return false;
    }
    const choice = rowAt(reading.cleanup.entries, departure.entry.position).failure;
    if (choice !== null && (is<PassOn>(choice) || is<NativeHandler>(choice))) {
        return true;
    }
    const first = reading.cleanup.first(is<EnterCleanup>(choice) ? choice.entry : departure.entry);
    if (!is<EntryKey>(first)) {
        return true;
    }
    const entry = rowAt(reading.cleanup.entries, first.position);
    const scope = entry.scope;
    const terminal = frame.terminal;
    return (
        is<OrderedStart>(entry.start) &&
        terminal !== null &&
        scope !== null &&
        terminal.position === scope.position &&
        entry.install === null &&
        rowCount(entry.sample) === 0 &&
        rowCount(entry.changes) === 0 &&
        !is<EntryKey>(entry.success)
    );
}

export function openLoop(frame: mut<Frame>, loop: StatementRef): void {
    const signal = frame.link.tree.bindings.add(new Binding(null));
    appendRow(frame.loops, new LoopBoundary(loop, signal));
    frame.begin();
}

function signalFor(boundary: mut<LoopBoundary>, loop: StatementRef, again: boolean): uint32 {
    for (let i: uint32 = 0; i < rowCount(boundary.crossings); i += 1) {
        const edge = rowAt(boundary.crossings, i);
        if (edge.loop.position === loop.position && edge.again === again) {
            return i + 1;
        }
    }
    appendRow(boundary.crossings, new Crossing(loop, again));
    return rowCount(boundary.crossings);
}

export function loopJump(frame: mut<Frame>, loop: StatementRef, again: boolean): void {
    const count = rowCount(frame.loops);
    if (count === 0 || loop.owner.serial !== frame.body.owner.serial) {
        throw new Error("Loop destination outside the current body");
    }
    const signal = rowAt(frame.loops, count - 1).signal;
    const local = rowAt(frame.loops, count - 1).loop.position === loop.position;
    if (!local || rowCount(rowAt(frame.loops, count - 1).crossings) !== 0) {
        const index: uint32 = local ? 0 : signalFor(editRow(frame.loops, count - 1), loop, again);
        const name = reference(frame.link.tree, signal);
        const value = integer(frame.link.tree, index);
        frame.statement(new Assign(name, value));
    }
    if (local && again) {
        frame.statement(jumpContinue);
    } else {
        frame.statement(jumpBreak);
    }
}

export function finishLoop(frame: mut<Frame>): void {
    const body = frame.end();
    const boundary = popRow(frame.loops);
    if (rowCount(boundary.crossings) !== 0) {
        // Mojo reports a first value that nothing reads.
        const last = body.count === 0 ? null : frame.link.tree.statement(body, body.count - 1);
        if (last !== null && is<While>(last) && last.test === null && signals(frame.link, last.body, boundary.signal)) {
            const type = frame.link.plain(intrinsicInt);
            frame.statement(new Variable(boundary.signal, type, null));
        } else {
            const zero = integer(frame.link.tree, 0);
            frame.statement(new Inferred(boundary.signal, zero, false));
        }
    }
    frame.include(body);
    for (let i: uint32 = 0; i < rowCount(boundary.crossings); i += 1) {
        const edge = rowAt(boundary.crossings, i);
        const signal = reference(frame.link.tree, boundary.signal);
        const value = integer(frame.link.tree, i + 1);
        const test = binary(frame.link.tree, operatorEqual, signal, value);
        frame.begin();
        loopJump(frame, edge.loop, edge.again);
        const forward = frame.end();
        frame.statement(new If(test, forward, null));
    }
}

export function returnScalar(frame: mut<Frame>, value: ExpressionId): void {
    const slot = frame.pendingReturn;
    const place = slot === null ? null : slot.value;
    if (slot === null || place === null) {
        frame.statement(new Return(value));
        return;
    }
    frame.statement(new Assign(place, value));
    leaveSlot(frame, slot);
}

function leaveSlot(frame: mut<Frame>, slot: ReturnSlot): void {
    const boundary = slot.boundary;
    if (boundary !== null) {
        loopJump(frame, boundary, false);
    }
}

export function checkedOperation(
    reading: Reading,
    frame: mut<Frame>,
    event: Event,
    value: ExpressionId,
    type: TypeId | null,
): ExpressionId {
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    if (
        failed !== null &&
        is<Path>(failed) &&
        !frame.link.inDevice() &&
        (grouped(reading, frame, event) || !passThrough(reading, frame, failed.transfer))
    ) {
        let result = value;
        if (type !== null) {
            const form = valueType(frame.link, type);
            const name = frame.link.tree.bindings.add(new Binding(null));
            frame.statement(new Variable(name, form, null));
            result = reference(frame.link.tree, name);
        }
        frame.begin();
        if (type === null) {
            frame.statement(new Evaluate(value, true));
        } else {
            frame.statement(new Assign(result, value));
        }
        const code = frame.end();
        const handler = failureHandler(reading, frame, event, failed.transfer, null);
        frame.statement(new Protect(code, handler, null));
        return result;
    }
    if (type === null) {
        frame.statement(new Evaluate(value, true));
    }
    if (failed !== null) {
        failing(reading, frame, event, is<Impossible>(failed) ? impossibleSignal : nativeSignal);
    }
    return value;
}

function grouped(reading: Reading, frame: Frame, event: Event): boolean {
    if (rowCount(frame.nativeRoutes) === 0 || frame.context !== null || is<Outcomes>(event.outcomes)) {
        return false;
    }
    const groups = reading.cleanup.nativeGroups(event);
    return rowCount(groups) > 1;
}

// One outcome that several native routes share. A resumed wait enters the cleanup of its body.
export class GroupedOutcome implements ImplicitlyCopyable {
    readonly signal: Signal;
    readonly failure: ExpressionId | null;
    readonly resumes: boolean;

    constructor(signal: Signal, failure: ExpressionId | null, resumes: boolean) {
        this.signal = signal;
        this.failure = failure;
        this.resumes = resumes;
    }
}

export function groupTransfer(reading: Reading, frame: mut<Frame>, event: Event, outcome: GroupedOutcome): void {
    const signal = outcome.signal;
    const selector = rowAt(frame.nativeRoutes, rowCount(frame.nativeRoutes) - 1).selector;
    const groups = reading.cleanup.nativeGroups(event);
    const outer = frame.context;
    let rest: Block | null = null;
    for (let i = rowCount(groups); i > 0; i -= 1) {
        const group = rowAt(groups, i - 1);
        frame.context = new ActiveRow(event.point, group.representative);
        const edge: borrow<Outcome | null> = signal.outcome(event.at(group.representative));
        frame.begin();
        if (edge !== null) {
            frame.emission.handle(event, group, signal, disposition(edge));
            if (is<Path>(edge)) {
                if (outcome.resumes) {
                    enterCleanup(reading, frame, edge.transfer, null, null);
                } else {
                    depart(reading, frame, edge.transfer, null, outcome.failure);
                }
            }
        }
        const body = frame.end();
        frame.context = outer;
        if (rest === null || (body.count === 0 && rest.count === 0)) {
            rest = body;
            continue;
        }
        const selected = inGroup(frame, event, group, selector);
        frame.begin();
        frame.statement(new If(selected, body, rest));
        rest = frame.end();
    }
    if (rest !== null) {
        frame.include(rest);
    }
}

function failureHandler(
    reading: Reading,
    frame: mut<Frame>,
    event: Event,
    departure: Departure,
    native: ExpressionId | null,
): Handler {
    if (!grouped(reading, frame, event)) {
        failing(reading, frame, event, writtenSignal);
        return caughtFailure(reading, frame, departure, null, native);
    }
    return caughtFailure(reading, frame, event, null, native);
}

export function checkSplit(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    base: ExpressionId,
    at: ExpressionId,
): void {
    const event = eventAt(reading.body, point);
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    if (failed !== null) {
        if (is<Impossible>(failed)) {
            failing(reading, frame, event, impossibleSignal);
        } else {
            const size = counted(frame.link, base);
            const site = frame.link.place(event.site);
            const check = runtimeCall3(frame.link, runtimeSplitcheck, at, size, site);
            checkedOperation(reading, frame, event, check, null);
        }
    }
    complete(reading, frame, point);
}
