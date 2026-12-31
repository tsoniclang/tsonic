import type { TypeId } from "@types/rows/type-rows";
import { Sequence } from "@core/bodies/statements";
import { sameNode } from "@core/bodies/structure";
import type { StatementRef } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import type { ImplicitlyCopyable, uint32, borrow, mut } from "@platform/core";
import { rowAt, rowCount, appendRow, editRow } from "@platform/list";
import { ConstructorBody, Task } from "@program/targets/control/bodies";
import type { Form, Signal } from "@program/targets/control/bodies";
import { OrderedStart, EnterCleanup, PassOn, Handler as NativeHandler } from "@program/targets/control/cleanup";
import type { NativeGroup } from "@program/targets/control/cleanup";
import {
    FinalizeAt,
    EntryKey,
    Outcomes,
    BreakTo,
    Closing,
    ContinueAt,
    Raise,
    ReturnResult,
} from "@program/targets/control/events";
import type { Event, Departure, Pending, Arrival, Context } from "@program/targets/control/events";
import { applied2 } from "../adapters/apply.js";
import { settle } from "../expressions/places.js";
import { eventAt } from "../frame/events.js";
import { binary, integer, method0, method1, reference, take } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { LoopBoundary, Crossing, DeferredExit, concreteBase } from "../frame/frame.js";
import type { Frame, CatchBoundary, ReturnSlot } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { followed, movedOut } from "../slots/moved.js";
import { joinParts } from "../slots/split.js";
import { valueType } from "../types/typing.js";
import { runtimeReadyTask, runtimeFailedTask, runtimeStepends } from "../../runtime/catalog.js";
import { needsFrame } from "../../selection/frames.js";
import { temporary } from "../../tree/binding.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { Evaluate, Assign, Return, Raise as Throw, jumpBreak, jumpContinue } from "../../tree/statement.js";

export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    // Nothing is in the place, and Mojo does not see that. An assignment would end a value.
    readonly empty: boolean;
    // A planned optional that no old end on this path has consumed yet.
    readonly optional: TypeId | null;
    constructor(
        place: ExpressionId,
        value: ExpressionId,
        pointer: uint32 | null,
        empty: boolean,
        optional: TypeId | null,
    ) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
        this.optional = optional;
    }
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

export function grouped(reading: Reading, frame: Frame, event: Event): boolean {
    if (rowCount(frame.nativeRoutes) === 0 || frame.context !== null || is<Outcomes>(event.outcomes)) {
        return false;
    }
    const groups = reading.cleanup.nativeGroups(event);
    return rowCount(groups) > 1;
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

// The first release of an exit that stands outside of the native handler around it and can fail.
export function outside(reading: Reading, frame: Frame, exit: Departure): EntryKey | null {
    const failure = rowAt(reading.cleanup.entries, exit.entry.position).failure;
    return beyond(reading, frame, is<EnterCleanup>(failure) ? failure.entry : exit.entry);
}

export function beyond(reading: Reading, frame: Frame, start: EntryKey): EntryKey | null {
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
        const advance = rowAt(frame.loops, count - 1).advance;
        if (advance !== null) {
            frame.statement(advance);
        }
        frame.statement(jumpContinue);
    } else {
        frame.statement(jumpBreak);
    }
}

export function openLoop(frame: mut<Frame>, loop: StatementRef): void {
    const signal = frame.link.tree.bindings.add(temporary("signal", 1));
    appendRow(frame.loops, new LoopBoundary(loop, signal));
    frame.begin();
}

function leaveSlot(frame: mut<Frame>, slot: ReturnSlot): void {
    const boundary = slot.boundary;
    if (boundary !== null) {
        loopJump(frame, boundary, false);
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
    } else if (is<Raise>(reason) || (is<Closing>(reason) && (payload !== null || failure !== null))) {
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

export function defer(frame: mut<Frame>, exit: DeferredExit): void {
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

export function inGroup(frame: mut<Frame>, event: Event, group: NativeGroup, selector: ExpressionId): ExpressionId {
    let selected: ExpressionId | null = null;
    for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
        const context: borrow<Context> = event.at(rowAt(group.indices, j)).context;
        const entry = rowAt(context.waiting, 0).entry;
        const index = integer(frame.link.tree, entry + 1);
        const match = binary(frame.link.tree, operatorEqual, selector, index);
        selected = selected === null ? match : binary(frame.link.tree, operatorOr, selected, match);
    }
    if (selected === null) {
        throw new Error("Empty native finalizer group");
    }

    return selected;
}

export function preserve(
    reading: Reading,
    frame: mut<Frame>,
    arrival: FinalizeAt,
    pending: Pending,
    failure: ExpressionId | null,
): boolean {
    const route = frame.route;
    if (route === null || !sameNode(route.target, arrival.body)) {
        if (rowCount(frame.nativeRoutes) !== 0) {
            selectNative(reading, frame, arrival);
        }
        return false;
    }
    const source = pending.payload;
    if (source !== null || failure !== null) {
        const suite = reading.body.statement(arrival.body);
        if (!is<Sequence>(suite.kind)) {
            throw new Error("Expected a lexical finalizer sequence");
        }
        const enter = eventAt(reading.body, suite.kind.enter);
        const active: borrow<Context> = enter.at(arrival.context).context;
        const waiting = rowAt(active.waiting, 0).pending;
        const payload = waiting.payload;
        if (payload !== null && (failure !== null || (source !== null && payload.position !== source.position))) {
            let value = failure;
            if (failure !== null) {
                frame.failureRead = true;
            }
            if (value === null && source !== null) {
                if (pending.mode.owned() && frame.kept(source)) {
                    const home = frame.home(source);
                    value = method0(frame.link.tree, home, "take");
                } else {
                    value = frame.local(source);
                }
            }
            if (value === null) {
                throw new Error("Missing waiting value");
            }
            const type = reading.body.binding(payload).type;
            const held =
                waiting.mode.owned() && followed(frame.link.tree, value) ? movedOut(frame.link, type, value) : value;
            settle(reading, frame, payload, held);
        }
    }
    const context = integer(frame.link.tree, arrival.context + 1);
    frame.statement(new Assign(route.selector, context));
    loopJump(frame, route.boundary, false);
    return true;
}

function selectNative(reading: Reading, frame: mut<Frame>, arrival: FinalizeAt): void {
    for (let i: uint32 = 0; i < rowCount(frame.nativeRoutes); i += 1) {
        if (sameNode(rowAt(frame.nativeRoutes, i).target, arrival.body)) {
            const selector = rowAt(frame.nativeRoutes, i).selector;
            const context = integer(frame.link.tree, arrival.context + 1);
            frame.statement(new Assign(selector, context));
            break;
        }
    }
    const suite = reading.body.statement(arrival.body);
    if (!is<Sequence>(suite.kind)) {
        throw new Error("Expected a protected sequence at finalizer entry");
    }
    const enter = eventAt(reading.body, suite.kind.enter);
    const context: borrow<Context> = enter.at(arrival.context).context;
    if (rowCount(context.waiting) === 0) {
        return;
    }
    const active = rowAt(context.waiting, 0);
    if (rowCount(active.resume) !== 0) {
        const next = rowAt(active.resume, 0);
        if (is<FinalizeAt>(next)) {
            selectNative(reading, frame, next);
        }
    }
}

export function eagerAnswer(frame: mut<Frame>, result: ExpressionId | null, failed: boolean): ExpressionId {
    const type = frame.link.program.types.argument(frame.body.signature.result.type, 0);
    const form = valueType(frame.link, type);
    const number = integer(frame.link.tree, frame.link.names.frames.number(frame.body.number, null));
    const value = result ?? frame.link.tree.addExpression(absent);
    return applied2(frame.link, failed ? runtimeFailedTask : runtimeReadyTask, form, value, number);
}

export function finishStep(frame: mut<Frame>, item: ExpressionId | null, closing: boolean): void {
    if (!closing && is<Task>(frame.body.form)) {
        const result = item ?? frame.link.tree.addExpression(absent);
        const base = concreteBase(frame);
        const finish = method1(frame.link.tree, base, "completed", result);
        frame.statement(new Return(finish));
        return;
    }
    const binding = frame.link.runtime(runtimeStepends);
    const signal = reference(frame.link.tree, binding);
    frame.statement(new Return(signal));
}
