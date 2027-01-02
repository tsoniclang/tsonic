import { declaredAt } from "../expressions/declared.js";
import { calledOrigin } from "../expressions/origins.js";
import { grant } from "../expressions/origins.js";
import { readsDestination } from "../expressions/growth.js";
import { Block } from "../../tree/block.js";
import { Id } from "@base/identity/id";
import { Call } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { ExpressionRef } from "@core/bodies/structure";
import type { Point } from "@core/bodies/structure";
import { projection, MachineTarget } from "@core/operations/machine";
import type { ExternalKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { Error, is } from "@platform/core";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { popRow, rowAt, rowCount } from "@platform/list";
import {
    Callable,
    signalCompleted,
    signalLeft,
    signalReplacement,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
    Device,
} from "@program/targets/control/bodies";
import type { Target, Invocation } from "@program/targets/control/bodies";
import { Impossible, MeasuredLength, TestOnly, AlwaysCheck, BoundCheck, Path } from "@program/targets/control/events";
import type { Suspension, Use, Event, Outcome, Departure } from "@program/targets/control/events";
import { kindVoid, kindNever } from "@types/domains/domains";
import type { Fault } from "@types/domains/operators";
import { ownedPassing, readPassing, mutablePassing, type PassingMode } from "@types/rows/type-rows";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall3 } from "../adapters/apply.js";
import { deviceBound } from "../adapters/checks.js";
import { counted } from "../adapters/view.js";
import { checkedValue, protectProved, translated } from "../cleanup/ends.js";
import { entryBlock, complete, depart, groupTransfer, caughtFailure } from "../cleanup/entries.js";
import { beyond, arrive, defer, GroupedOutcome, grouped, passThrough, outside, loopJump } from "../cleanup/route.js";
import { reserveHome, save, settle, directCallee } from "../expressions/places.js";
import { signals } from "../frame/ends.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { integer, binary, reference } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { DeferredExit } from "../frame/frame.js";
import type { Frame, CatchBoundary } from "../frame/frame.js";
import { type Held, converted, exposed, heldOf, resultHeld, heldValue, holding, initialized } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import { failing, handled, disposition } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import {
    valueType,
    declaredContent,
    contentType,
    wholeResult,
    resultPointer,
    readFrom,
    wildcard,
} from "../types/typing.js";
import { InputType, typedInput } from "../values/union.js";
import { runtimeCheckindex, runtimeSplitcheck } from "../../runtime/catalog.js";
import { temporary } from "../../tree/binding.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { operatorEqual } from "../../tree/operator.js";
import {
    BeforeCall,
    If,
    Inferred,
    Assign,
    Evaluate,
    Handler,
    Protect,
    Stop,
    Variable,
    While,
} from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";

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
                    const name = frame.link.tree.bindings.add(temporary("payload", 1));
                    const form = contentType(frame.link, reading.body.binding(payload).type, mode);
                    const declared = initialized(frame.link, name, form, value, false);
                    frame.statement(declared);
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

// The function raises an error of Mojo and not the Failure of the program.
export function raisesNative(link: Link, target: Target): boolean {
    return is<Id<ExternalKey>>(target) && link.names.functions.translates(target);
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

// A protected expression can have several independent origins, some unnamed until the call is typed.
function beforeCall(frame: mut<Frame>, form: Id<Type>, call: ExpressionId | null): ExpressionId {
    const name = frame.link.tree.bindings.add(temporary("result", 1));
    if (call !== null && wildcard(frame.link, form)) {
        frame.statement(new BeforeCall(name, call));
    } else {
        frame.statement(new Variable(name, form, null));
    }
    return reference(frame.link.tree, name);
}

// try: t_1 = call() except: unreached()
export function unraised(frame: mut<Frame>, form: Id<Type> | null, value: ExpressionId): ExpressionId | null {
    let result: ExpressionId | null = null;
    if (form !== null) {
        result = beforeCall(frame, form, value);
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

function callStatement(call: ExpressionId, stops: boolean): Statement {
    if (stops) {
        return new Stop(call);
    }
    return new Evaluate(call, true);
}

// How the result of a call arrives: as a value, a loan or a change.
export function givenMode(reading: Reading, call: Invocation): PassingMode {
    const signature = call.signature;
    const target: borrow<Target> = call.target;
    if (is<MachineTarget>(target)) {
        return projection(target) ?? ownedPassing;
    }
    if (is<CallSignature>(signature)) {
        return signature.content;
    }
    const access = reading.program.types.resultBinding(signature).access;
    return access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
}

function protectedBody(
    frame: mut<Frame>,
    block: Block | null,
    value: ExpressionId | null,
    result: ExpressionId | null,
    stops: boolean,
): Block {
    if (block !== null) {
        return block;
    }
    if (value === null) {
        throw new Error("Missing invocation");
    }
    frame.begin();
    if (result === null) {
        frame.statement(callStatement(value, stops));
    } else {
        frame.statement(new Assign(result, value));
    }
    return frame.end();
}

// A variable for the result of a call, and the value that it gets.
class CallStorage {
    readonly form: Id<Type> | null;
    readonly value: ExpressionId | null;

    constructor(form: Id<Type> | null, value: ExpressionId | null) {
        this.form = form;
        this.value = value;
    }
}

// What a call gives, and how it arrives.
class GivenResult implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly held: Held;
    readonly whole: boolean;

    constructor(declared: TypeId | null, type: TypeId, mode: PassingMode, held: Held, whole: boolean) {
        this.declared = declared;
        this.type = type;
        this.mode = mode;
        this.held = held;
        this.whole = whole;
    }
}

function callStorage(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    given: GivenResult | null,
    value: ExpressionId | null,
): CallStorage {
    if (given === null) {
        return new CallStorage(null, value);
    }
    const form = given.whole
        ? resultPointer(frame.link, given.type)
        : declaredContent(frame.link, given.declared, given.type, given.mode);
    const origin = value === null ? null : calledOrigin(reading, frame, call, given.mode, given.held);
    if (origin === null || value === null) {
        return new CallStorage(form, value);
    }
    const named = readFrom(frame.link, form, origin, origin);
    if (given.held.same(heldValue)) {
        return new CallStorage(named, converted(frame.link, named, value));
    }
    const place = exposed(frame.link, value, given.held);
    return new CallStorage(named, grant(frame.link, origin, place, given.held));
}

export function callResult(
    reading: Reading,
    frame: mut<Frame>,
    point: Point,
    operation: ExpressionId | Block | null,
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
    const mode = givenMode(reading, call.target);
    const body = frame.link.layout.directBody(call.target);
    const whole = wholeResult(frame.link, body, type, mode);
    const declared = declaredAt(frame, node);
    const held = resultHeld(heldOf(frame.link, declared, type, mode), whole);
    const kind = frame.link.program.types.kind(type);
    const returns = !kind.same(kindVoid) && !kind.same(kindNever);
    const arrives = returns ? new GivenResult(declared, type, mode, held, whole && held.parameter === null) : null;
    // The author of a native function chooses its Mojo result, so only our own functions give `Never`.
    const stops = kind.same(kindNever) && !is<Id<ExternalKey>>(target);
    const event = eventAt(reading.body, point);
    const outcomes = outcomesAt(event, frame.contextAt(event));
    const failure: borrow<Outcome | null> = outcomes.failed;
    // A device operation is no function of the links, and it raises nothing on the host.
    const device = is<Device>(call.target.domain);
    const native =
        failure !== null && !device && raisesNative(frame.link, target)
            ? frame.link.place(reading.body.site(event.point))
            : null;
    const block = is<Block>(operation) ? operation : null;
    const value = is<Block>(operation) ? null : operation;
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
        (block !== null || result !== null)
    ) {
        const storage = callStorage(reading, frame, call, arrives, block === null ? result : null);
        const form = storage.form;
        if (form === null) {
            result = null;
        } else {
            result = beforeCall(frame, form, storage.value);
            named = true;
        }
        const nativeCall = protectedBody(frame, block, storage.value, result, stops);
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
        if (block !== null) {
            frame.include(block);
        } else if (result !== null && provedCall(reading, frame, call, failure)) {
            const storage = callStorage(reading, frame, call, arrives, result);
            result = unraised(frame, storage.form, storage.value ?? result);
            named = returns;
        } else if (native !== null && value !== null) {
            const answer = result ?? value;
            const storage = callStorage(reading, frame, call, arrives, answer);
            result = translated(frame, storage.form, storage.value ?? answer, native);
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
            (mode.owned() && readsDestination(reading, frame, node, call.inputs, call.receiver)) ||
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
    return type.same(expression.type)
        ? given
        : typedInput(frame, type, new InputType(expression.type, declared), mode.owned(), given);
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
            const test = deviceBound(reading, frame, check, reading.body.site(event.point), length);
            if (failed !== null) {
                failing(reading, frame, event, disposition(failed));
            }
            complete(reading, frame, point);
            return test;
        }
        const index = checkedValue(reading, frame, check.index);
        const place = frame.link.place(reading.body.site(event.point));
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
            result = beforeCall(frame, form, value);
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
            const site = frame.link.place(reading.body.site(event.point));
            const check = runtimeCall3(frame.link, runtimeSplitcheck, at, size, site);
            checkedOperation(reading, frame, event, check, null);
        }
    }
    complete(reading, frame, point);
}
