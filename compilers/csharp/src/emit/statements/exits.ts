import { signalCompleted, signalLeft } from "@program/targets/control/bodies";
import { Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import type { ImplicitlyCopyable } from "@platform/core";
import { distinct } from "../../tree/item.js";
import { rowAt, rowCount, type List } from "@platform/list";
import { type StatementRef, Install, Leave } from "@core/bodies/structure";
import { Sequence, type StatementKind, type Protected } from "@core/bodies/statements";
import {
    type Use,
    type Suspension,
    type ItemDelivery,
    FinalizeAt,
    type Waiting,
    Outcomes,
    Normal,
    BreakTo,
    ContinueAt,
} from "@program/targets/control/events";
import { OpenReader, ReaderExit, FinalizerJoin } from "../frame/frame.js";
import { child, writeStatement } from "./statement.js";
import {
    Reader,
    Break,
    Continue,
    Declare,
    Assign,
    If,
    Try,
    BlockStatement,
    Goto,
    Label,
} from "../../tree/statement.js";
import { Syntax, DefaultValue } from "../../tree/expression.js";
import { Type } from "../../tree/type.js";
import { eventAt, emitGroup, handled } from "../frame/events.js";
import { type Event, type Outcome, Path } from "@program/targets/control/events";
import { Finish, ReturnResult, Raise, Closing } from "@program/targets/control/events";
import { Return, Raise as Throw, Yield } from "../../tree/statement.js";
import { Reference } from "../../tree/expression.js";
import { completeAt, enterCleanup } from "../cleanup/entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Arrival, type Departure } from "@program/targets/control/events";

export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    enterCleanup(frame, source, departure, null);
    arrive(frame, source, departure);
}

export function arrive(frame: mut<Frame>, source: Source, transfer: Departure): void {
    const arrival = transfer.arrival;
    if (is<FinalizeAt>(arrival) && is<Normal>(transfer.pending.reason)) {
        redirect(frame, arrival, null, null, null);
        return;
    }
    if (!is<Finish>(arrival)) {
        // A local point resumes in its block. CLR protection owns handler and finally arrivals.
        return;
    }
    const pending = transfer.pending;
    const payload = pending.payload;
    const reason = pending.reason;
    if (is<ReturnResult>(reason)) {
        const index = payload === null ? null : frame.homes.local(payload);
        const result = index === null ? null : frame.add(new Reference(index));
        frame.emit(new Return(result, !pending.mode.owned()));
    } else if (is<Raise>(reason)) {
        const index = payload === null ? null : frame.homes.local(payload);
        const value = index === null ? null : frame.add(new Reference(index));
        frame.emit(new Throw(value));
    } else if (is<Closing>(reason)) {
        frame.emit(new Yield(null));
    }
}

export function leaving(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    payload: uint32 | null,
    mode: string,
): WrittenExit {
    const events: borrow<List<Event>> = source.body.statement(id).events;
    const prefix = frame.routine.child();
    frame.routine.enter(prefix);
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (event.reachable && is<Install>(event.phase)) {
            completeAt(frame, source, event.point);
        }
        if (event.reachable && is<Leave>(event.phase)) {
            const groups = source.cleanup.nativeGroups(event);
            const count = rowCount(groups);
            frame.routine.leave();
            let held = payload !== null && count > 1 ? frame.hold(payload, mode) : payload;
            let installed = false;
            let redirected: uint32 = 0;
            for (let j: uint32 = 0; j < count; j += 1) {
                const group = rowAt(groups, j);
                const outcome: borrow<Outcome | null> = event.at(group.representative).left;
                handled(frame, event, group, signalLeft, outcome);
                if (!is<Path>(outcome)) {
                    continue;
                }
                const work = frame.routine.child();
                frame.routine.enter(work);
                enterCleanup(frame, source, outcome.transfer, null);
                frame.routine.leave();
                const destination = outcome.transfer.arrival;
                const pending = outcome.transfer.pending;
                const saved = pending.payload;
                const arm = frame.routine.child();
                frame.routine.enter(arm);
                let jumps = false;
                if (is<FinalizeAt>(destination) && !is<Raise>(pending.reason)) {
                    const target = saved === null ? null : frame.homes.local(saved);
                    jumps = redirect(frame, destination, held, target, work);
                    const continuation: borrow<List<Arrival>> = outcome.transfer.continuation;
                    for (let k: uint32 = 0; !jumps && k < rowCount(continuation); k += 1) {
                        const next = rowAt(continuation, k);
                        if (is<FinalizeAt>(next)) {
                            jumps = redirect(frame, next, held, target, work);
                        }
                    }
                    if (!jumps && target !== null && held !== null && frame.pendingResults.contains(target)) {
                        frame.routine.leave();
                        const previous = frame.type;
                        frame.type = frame.routine.variables[target].type;
                        const place = frame.add(new Reference(target));
                        frame.type = previous;
                        if (!installed) {
                            frame.emit(new Assign(place, held, "="));
                            installed = true;
                        }
                        held = place;
                        frame.routine.enter(arm);
                    }
                }
                if (jumps) {
                    redirected += 1;
                } else {
                    frame.routine.appendPrefix(work);
                }
                frame.routine.leave();
                frame.routine.enter(prefix);
                emitGroup(frame, event, group, count, arm);
                frame.routine.leave();
            }
            if (redirected !== 0 && redirected === count) {
                frame.routine.appendPrefix(prefix);
                if (count > 1) {
                    const invalid = frame.add(
                        new Syntax(["new global::System.Diagnostics.UnreachableException()"], []),
                    );
                    frame.emit(new Throw(invalid));
                }
                return new WrittenExit(null, true);
            }
            if (frame.routine.blocks[prefix].nodes.len() === 0) {
                return new WrittenExit(held, false);
            }
            const result = held === null || count > 1 || installed ? held : frame.hold(held, mode);
            frame.routine.appendPrefix(prefix);
            return new WrittenExit(result, false);
        }
    }
    frame.routine.leave();
    frame.routine.appendPrefix(prefix);
    return new WrittenExit(payload, false);
}

export class WrittenExit implements ImplicitlyCopyable {
    readonly value: uint32 | null;
    readonly redirected: boolean;
    constructor(value: uint32 | null, redirected: boolean) {
        this.value = value;
        this.redirected = redirected;
    }
}

export function overriding(frame: mut<Frame>, source: Source, node: Protected, last: StatementRef): void {
    const sequence: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(last).kind;
    if (!is<Sequence>(sequence)) {
        throw new Error("A projected finalizer requires a sequence");
    }
    const entry = eventAt(source.body, sequence.enter);
    openJoin(frame, last, entry);
    const fault = protectedBody(frame, source, node, entry);
    const join = frame.joins.pop();
    if (join === null) {
        throw new Error("Missing C# finalizer join");
    }
    if (join.jumped) {
        frame.emit(new Label(join.label));
    }
    const selector = join.selector;
    if (selector !== null) {
        frame.waiting.set(last.position, selector);
    }
    frame.finalizers.push(last.position);
    const block = child(frame, source, last);
    frame.finalizers.pop();
    frame.waiting.remove(last.position);
    frame.emit(new BlockStatement(block));
    if (eventAt(source.body, sequence.fallthrough).reachable) {
        finishJoin(frame, source, join, entry, fault);
    }
}

function openJoin(frame: mut<Frame>, last: StatementRef, entry: Event): void {
    const rows: borrow<Outcomes | List<Outcomes>> = entry.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    let selector: uint32 | null = null;
    if (count > 1) {
        const home = frame.temporary(new Type("uint"), "pending");
        const zero = frame.add(new Syntax(["0U"], []));
        frame.emit(new Declare(home, zero, false));
        selector = home;
    }
    let join = new FinalizerJoin(last.position, frame.nextLabel, selector);
    frame.nextLabel += 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const wait = waiting(entry, i);
        const payload = wait.pending.payload;
        if (!is<ReturnResult>(wait.pending.reason) || payload === null) {
            continue;
        }
        const home = frame.homes.local(payload);
        if (!join.results.insert(home)) {
            continue;
        }
        let live = frame.pendingResults.contains(home);
        for (const outer of frame.joins) {
            if (outer.results.contains(home)) {
                live = true;
            }
        }
        if (!live) {
            const outer = frame.type;
            frame.type = frame.routine.variables[home].type;
            const initial = frame.add(new DefaultValue());
            frame.emit(new Declare(home, initial, false));
            frame.type = outer;
        }
    }
    frame.joins.push(move(join));
}

export function redirect(
    frame: mut<Frame>,
    destination: FinalizeAt,
    payload: uint32 | null,
    result: uint32 | null,
    prefix: uint32 | null,
): boolean {
    let i = frame.joins.len();
    while (i !== 0) {
        i -= 1;
        if (frame.joins[i].body !== destination.body.position) {
            continue;
        }
        if (payload !== null && result !== null) {
            const place = frame.add(new Reference(result));
            frame.emit(new Assign(place, payload, "="));
        }
        if (prefix !== null) {
            frame.routine.appendPrefix(prefix);
        }
        const selector = frame.joins[i].selector;
        if (selector !== null) {
            const place = frame.add(new Reference(selector));
            const choice = frame.add(new Syntax([`${destination.context}U`], []));
            frame.emit(new Assign(place, choice, "="));
        }
        if (prefix !== null) {
            jumpToJoin(frame, i);
        }
        return true;
    }
    return false;
}

function protectedBody(frame: mut<Frame>, source: Source, node: Protected, entry: Event): uint32 | null {
    const handler = node.handler;
    const rows: borrow<Outcomes | List<Outcomes>> = entry.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    let raised: uint32 | null = null;
    for (let i: uint32 = 0; i < count; i += 1) {
        if (is<Raise>(waiting(entry, i).pending.reason)) {
            raised = i;
        }
    }
    const live = handler !== null && source.body.statement(handler.body).reachable;
    const wrap = raised !== null && (node.offers.body || (live && node.offers.handler));
    if (wrap) {
        openReader(frame);
    }
    const outside = frame.routine.child();
    frame.routine.enter(outside);
    if (live) {
        protectedRegion(frame, source, node, null);
    } else {
        writeStatement(frame, source, node.body);
    }
    frame.routine.leave();
    if (raised === null) {
        frame.emit(new BlockStatement(outside));
        return null;
    }
    frame.requests.runtime.faults = true;
    const fault = frame.temporary(new Type("global::Tsonic.Runtime.Fault"), "pendingFault");
    const empty = frame.add(new Syntax(["null!"], []));
    frame.emit(new Declare(fault, empty, false));
    const local = frame.temporary(new Type("global::Tsonic.Runtime.ErrorValue"), "caught");
    const block = frame.routine.child();
    frame.routine.enter(block);
    const held = frame.add(new Reference(local));
    const error = frame.add(new Syntax(["", ".Exception"], [held]));
    const target = frame.add(new Reference(fault));
    frame.emit(new Assign(target, error, "="));
    const last = node.finalizer;
    if (last !== null) {
        redirect(frame, new FinalizeAt(last, raised), null, null, null);
    }
    frame.routine.leave();
    let guard = new Try(outside, local, block, null);
    if (wrap) {
        guard.delayed = distinct("failure", frame.routine.taken);
        guard.reader = closeReader(frame);
    }
    frame.emit(move(guard));
    return fault;
}

function waiting(entry: Event, index: uint32): borrow<Waiting, entry> {
    return rowAt(entry.at(index).context.waiting, 0);
}

function finishJoin(frame: mut<Frame>, source: Source, join: FinalizerJoin, entry: Event, fault: uint32 | null): void {
    const rows: borrow<Outcomes | List<Outcomes>> = entry.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    const selector = join.selector;
    let normal = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const wait = waiting(entry, i);
        if (is<Normal>(wait.pending.reason)) {
            normal = true;
            continue;
        }
        if (selector === null) {
            resumeWaiting(frame, source, wait, fault);
            return;
        }
        const subject = frame.add(new Reference(selector));
        const condition = frame.add(new Syntax(["", ` == ${i}U`], [subject]));
        const block = frame.routine.child();
        frame.routine.enter(block);
        resumeWaiting(frame, source, wait, fault);
        frame.routine.leave();
        frame.emit(new If(condition, block, null));
    }
    if (!normal) {
        const invalid = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
        frame.emit(new Throw(invalid));
    }
}

function resumeWaiting(frame: mut<Frame>, source: Source, pending: Waiting, fault: uint32 | null): void {
    const reason = pending.pending.reason;
    const slot = pending.pending.payload;
    const home = slot === null ? null : frame.homes.local(slot);
    const result = home === null ? null : frame.add(new Reference(home));
    for (let i: uint32 = 0; !is<Raise>(reason) && i < rowCount(pending.resume); i += 1) {
        const next = rowAt(pending.resume, i);
        if (is<FinalizeAt>(next)) {
            const prefix = frame.routine.child();
            if (redirect(frame, next, result, home, prefix)) {
                return;
            }
        }
    }
    if (is<ReturnResult>(reason)) {
        if (is<SequenceBody | AsyncSequence>(source.body.form)) {
            frame.emit(new Yield(null));
        } else {
            frame.emit(new Return(result, !frame.routine.result.refReturn.isEmpty()));
        }
    } else if (is<BreakTo>(reason)) {
        loopExit(frame, reason.loop, true);
    } else if (is<ContinueAt>(reason)) {
        loopExit(frame, reason.loop, false);
    } else if (is<Closing>(reason)) {
        frame.emit(new Yield(null));
    } else if (is<Raise>(reason) && fault !== null) {
        const error = frame.add(new Reference(fault));
        frame.emit(new Throw(error));
    }
}

export function loopExit(frame: mut<Frame>, loop: StatementRef, breaking: boolean): void {
    let i = frame.loops.len();
    while (i !== 0) {
        i -= 1;
        if (frame.loops[i] !== loop.position) {
            continue;
        }
        if (acrossReader(frame, new ReaderExit(i, loop, breaking))) {
            return;
        }
        const count = frame.switches.len();
        const intercepted = breaking && count !== 0 && frame.switches[count - 1] > i;
        const block = frame.loopBlocks[i];
        const explicitStep = !breaking && frame.routine.blocks[block].advanceAt !== null;
        if (explicitStep || (!breaking && i + 1 !== frame.loops.len())) {
            if (frame.routine.blocks[block].advance.isEmpty()) {
                const name = distinct("nextIteration", frame.routine.taken);
                frame.routine.blocks[block].advance = name;
            }
            frame.emit(new Continue(frame.routine.blocks[block].advance));
            return;
        }
        let label = "";
        if (intercepted || i + 1 !== frame.loops.len()) {
            if (frame.routine.blocks[block].label.isEmpty()) {
                const name = distinct("outer", frame.routine.taken);
                frame.routine.blocks[block].label = name;
            }
            label = frame.routine.blocks[block].label;
        }
        if (breaking) {
            frame.emit(new Break(label));
        } else {
            frame.emit(new Continue(label));
        }
        return;
    }
    throw new Error("Loop exit outside its target");
}

export function nativeFinally(frame: mut<Frame>, source: Source, last: StatementRef): uint32 {
    reservePending(frame, source, last);
    frame.finalizers.push(last.position);
    const block = child(frame, source, last);
    frame.finalizers.pop();
    const selector: uint32 | null = frame.waiting.get(last.position);
    if (selector !== null) {
        const initial = frame.add(new Syntax(["0U"], []));
        frame.emit(new Declare(selector, initial, false));
    }
    return block;
}

export function selectNative(frame: mut<Frame>, departure: Departure): void {
    if (frame.waiting.len() === 0) {
        return;
    }
    for (let i: uint32 = 0; i <= rowCount(departure.continuation); i += 1) {
        const destination = i === 0 ? departure.arrival : rowAt(departure.continuation, i - 1);
        if (is<FinalizeAt>(destination)) {
            const selector: uint32 | null = frame.waiting.get(destination.body.position);
            if (selector !== null) {
                const home = frame.add(new Reference(selector));
                const index = frame.add(new Syntax([`${destination.context}U`], []));
                frame.emit(new Assign(home, index, "="));
            }
        }
    }
}

export function writeFallthrough(frame: mut<Frame>, source: Source, id: StatementRef, event: Event): void {
    if (event.resumesWaiting) {
        completeAt(frame, source, event.point);
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const choices = event.at(group.representative);
        const result: borrow<Outcome | null> = choices.completed;
        const implicit: borrow<Outcome | null> = choices.left;
        handled(frame, event, group, signalCompleted, result);
        handled(frame, event, group, signalLeft, implicit);
        const block = frame.routine.child();
        frame.routine.enter(block);
        if (is<Path>(result)) {
            depart(frame, source, result.transfer);
        } else if (is<Path>(implicit)) {
            enterCleanup(frame, source, implicit.transfer, null);
            if (id.position === source.body.root.position) {
                if (is<Task>(source.body.form)) {
                    frame.emit(new Return(null, false));
                } else if (is<SequenceBody | AsyncSequence>(source.body.form)) {
                    frame.emit(new Yield(null));
                }
            }
        }
        frame.routine.leave();
        emitGroup(frame, event, group, rowCount(groups), block);
    }
}

function reservePending(frame: mut<Frame>, source: Source, last: StatementRef): void {
    const sequence: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(last).kind;
    if (!is<Sequence>(sequence)) {
        throw new Error("A projected finalizer requires a sequence");
    }
    const entry = eventAt(source.body, sequence.enter);
    const rows: borrow<Outcomes | List<Outcomes>> = entry.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        const wait = waiting(entry, i);
        const payload = wait.pending.payload;
        if (payload === null || !is<ReturnResult>(wait.pending.reason) || !wait.pending.mode.owned()) {
            continue;
        }
        const local = frame.homes.local(payload);
        const type = frame.routine.variables[local].type;
        if (!type.storage() && !source.layout.shapes.selected.facts.hasDuty(source.body.binding(payload).type)) {
            continue;
        }
        if (!frame.pendingResults.insert(local)) {
            continue;
        }
        let declared = false;
        for (const join of frame.joins) {
            if (join.results.contains(local)) {
                declared = true;
            }
        }
        if (!declared) {
            const outer = frame.type;
            frame.type = type;
            const initial = frame.add(new DefaultValue());
            frame.emit(new Declare(local, initial, false));
            frame.type = outer;
        }
    }
}

export function protectedRegion(frame: mut<Frame>, source: Source, node: Protected, finalizer: uint32 | null): void {
    const handler = node.handler;
    const live = handler !== null && source.body.statement(handler.body).reachable;
    if (live && node.offers.body) {
        openReader(frame);
    }
    const body = child(frame, source, node.body);
    let reader: Reader | null = null;
    if (live && node.offers.body) {
        reader = closeReader(frame);
    }
    const error = handler === null || !live ? null : handler.error;
    const fault = error === null ? null : frame.homes.local(error);
    const caught = handler === null || !live ? null : child(frame, source, handler.body);
    let guard = new Try(body, fault, caught, finalizer);
    if (live && (node.offers.body || node.offers.handler)) {
        guard.delayed = distinct("failure", frame.routine.taken);
        guard.reader = move(reader);
    }
    frame.emit(move(guard));
}

function openReader(frame: mut<Frame>): void {
    const selector = frame.temporary(new Type("uint"), "departure");
    frame.readers.push(new OpenReader(selector, frame.loops.len(), frame.joins.len()));
}

function closeReader(frame: mut<Frame>): Reader {
    const reader = frame.readers.pop();
    if (reader === null) {
        throw new Error("Missing iterator boundary");
    }
    const continuation = frame.routine.child();
    frame.routine.enter(continuation);
    const selector = frame.add(new Reference(reader.selector));
    for (let i: uint32 = 0; i < reader.exits.len(); i += 1) {
        const exit = reader.exits[i];
        const branch = frame.routine.child();
        frame.routine.enter(branch);
        const loop = exit.loop;
        if (loop === null) {
            jumpToJoin(frame, exit.position);
        } else {
            loopExit(frame, loop, exit.breaking);
        }
        frame.routine.leave();
        const test = frame.add(new Syntax(["", ` == ${i + 2}U`], [selector]));
        frame.emit(new If(test, branch, null));
    }
    frame.routine.leave();
    const method = distinct("ReadProtected", frame.routine.taken);
    const cursor = distinct("reader", frame.routine.taken);
    const more = distinct("more", frame.routine.taken);
    return new Reader(method, cursor, more, reader.selector, continuation);
}

function acrossReader(frame: mut<Frame>, exit: ReaderExit): boolean {
    const depth = frame.readers.len();
    if (depth === 0) {
        return false;
    }
    const index = depth - 1;
    const limit = exit.loop === null ? frame.readers[index].joins : frame.readers[index].loops;
    if (exit.position >= limit) {
        return false;
    }
    const slot = frame.readers[index].selector;
    const code = frame.readers[index].exits.len() + 2;
    frame.readers[index].exits.push(exit);
    const selector = frame.add(new Reference(slot));
    const value = frame.add(new Syntax([`${code}U`], []));
    frame.emit(new Assign(selector, value, "="));
    frame.emit(new Yield(null));
    return true;
}

function jumpToJoin(frame: mut<Frame>, position: uint32): void {
    if (!acrossReader(frame, new ReaderExit(position, null, false))) {
        frame.joins[position].jumped = true;
        const label = frame.joins[position].label;
        frame.emit(new Goto(label));
    }
}
