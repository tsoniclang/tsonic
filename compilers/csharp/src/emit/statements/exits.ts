import {
    type Frame,
    redirect,
    FinalizerJoin,
    acrossReader,
    ReaderExit,
    OpenReader,
    jumpToJoin,
} from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    type Departure,
    FinalizeAt,
    Normal,
    Finish,
    ReturnResult,
    Raise,
    Closing,
    type Use,
    type Outcome,
    Path,
    type Arrival,
    type Event,
    Outcomes,
    type Waiting,
    BreakTo,
    ContinueAt,
    type Suspension,
    type ItemDelivery,
} from "@program/targets/control/events";
import { enterCleanup, completeAt } from "../cleanup/entries.js";
import { Reference, Syntax, DefaultValue } from "../../tree/expression.js";
import { Return, Raise as Throw, Yield, Assign, Declare, If, Continue, Break, Reader } from "../../tree/statement.js";
import {
    ReturnValue,
    type ThrowValue,
    type BreakLoop,
    type ContinueLoop,
    type CloseBody,
    type StatementKind,
    Sequence,
} from "@core/bodies/statements";
import { eventAt, handled, emitGroup } from "../frame/events.js";
import { rowCount, rowAt, type List } from "@platform/list";
import { signalLeft, SequenceBody, AsyncSequence, signalCompleted, Task } from "@program/targets/control/bodies";
import type { ImplicitlyCopyable } from "@platform/core";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { Type } from "../../tree/type.js";
import { distinct } from "../../tree/item.js";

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
    node: ReturnValue<Use> | ThrowValue<Use> | BreakLoop | ContinueLoop | CloseBody,
    payload: uint32 | null,
    mode: string,
): WrittenExit {
    const prefix = frame.routine.child();
    frame.routine.enter(prefix);
    if (is<ReturnValue<Use>>(node)) {
        const install = node.install;
        if (install !== null) {
            completeAt(frame, source, install);
        }
    }
    const event = eventAt(source.body, node.leave);
    if (event.reachable) {
        const groups = source.cleanup.nativeGroups(event);
        const count = rowCount(groups);
        frame.routine.leave();
        const binding = payload === null || count === 0 ? null : resultBinding(frame, event, mode);
        const shared = binding === null ? null : frame.homes.local(binding);
        const local = binding === null ? null : frame.departureLocal(binding);
        let held = payload !== null && count > 1 ? holdResult(frame, local, payload, mode) : payload;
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
        if (binding !== null && shared !== null) {
            frame.homes.rebind(binding, shared);
        }
        if (redirected !== 0 && redirected === count) {
            frame.routine.appendPrefix(prefix);
            if (count > 1) {
                const invalid = frame.add(new Syntax(["new global::System.Diagnostics.UnreachableException()"], []));
                frame.emit(new Throw(invalid));
            }
            return new WrittenExit(null, true);
        }
        if (frame.routine.blocks[prefix].nodes.len() === 0) {
            return new WrittenExit(held, false);
        }
        const result = held === null || count > 1 || installed ? held : holdResult(frame, local, held, mode);
        frame.routine.appendPrefix(prefix);
        return new WrittenExit(result, false);
    }
    frame.routine.leave();
    frame.routine.appendPrefix(prefix);
    return new WrittenExit(payload, false);
}

// A failing end releases the value that leaves under the binding that the departure names. The binding gets a local
// of this departure while its cleanup is written, because every return of the body has the same binding.
function resultBinding(frame: Frame, event: Event, mode: string): BindingRef | null {
    const outcome: borrow<Outcome | null> = event.at(0).left;
    if (!mode.isEmpty() || !is<Path>(outcome) || is<FinalizeAt>(outcome.transfer.arrival)) {
        return null;
    }
    const pending = outcome.transfer.pending;
    const payload = pending.payload;
    if (payload === null || !is<ReturnResult>(pending.reason) || !pending.mode.owned()) {
        return null;
    }
    return frame.pendingResults.contains(frame.homes.local(payload)) ? null : payload;
}

function holdResult(frame: mut<Frame>, local: uint32 | null, value: uint32, mode: string): uint32 {
    return local === null ? frame.hold(value, mode) : frame.declare(local, value);
}

export class WrittenExit implements ImplicitlyCopyable {
    readonly value: uint32 | null;
    readonly redirected: boolean;
    constructor(value: uint32 | null, redirected: boolean) {
        this.value = value;
        this.redirected = redirected;
    }
}

export function openJoin(frame: mut<Frame>, last: StatementRef, entry: Event): void {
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

export function waiting(entry: Event, index: uint32): borrow<Waiting, entry> {
    return rowAt(entry.at(index).context.waiting, 0);
}

export function finishJoin(
    frame: mut<Frame>,
    source: Source,
    join: FinalizerJoin,
    entry: Event,
    fault: uint32 | null,
): void {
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

export function writeFallthrough(frame: mut<Frame>, source: Source, id: StatementRef, event: Event): void {
    if (event.resumesWaiting) {
        completeAt(frame, source, event.point);
        return;
    }
    const departed = frame.routine.blocks[frame.routine.current].departs;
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
        } else if (is<Path>(implicit) || (result === null && implicit === null && !departed)) {
            // C# asks for a result at an end that only the checked program knows to be out of reach.
            if (is<Path>(implicit)) {
                enterCleanup(frame, source, implicit.transfer, null);
            }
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

export function reservePending(frame: mut<Frame>, source: Source, last: StatementRef): void {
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

export function openReader(frame: mut<Frame>): void {
    const selector = frame.temporary(new Type("uint"), "departure");
    frame.readers.push(new OpenReader(selector, frame.loops.len(), frame.joins.len()));
}

export function closeReader(frame: mut<Frame>): Reader {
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
