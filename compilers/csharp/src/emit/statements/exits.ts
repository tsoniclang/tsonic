import { type Frame, acrossReader, ReaderExit, OpenReader } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    type Departure,
    FinalizeAt,
    Finish,
    ReturnResult,
    Raise,
    Closing,
    type Use,
    type Outcome,
    Path,
    type Event,
    Outcomes,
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
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { Type } from "../../tree/type.js";
import { distinct } from "../../tree/item.js";

export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    enterCleanup(frame, source, departure, null);
    arrive(frame, departure);
}

export function arrive(frame: mut<Frame>, transfer: Departure): void {
    const arrival = transfer.arrival;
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
): uint32 | null {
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
        for (let j: uint32 = 0; j < count; j += 1) {
            const group = rowAt(groups, j);
            const outcome: borrow<Outcome | null> = event.at(group.representative).left;
            handled(frame, event, group, signalLeft, outcome);
            if (!is<Path>(outcome)) {
                continue;
            }
            const transfer: borrow<Departure> = outcome.transfer;
            const saved = transfer.pending.payload;
            if (
                !installed &&
                held !== null &&
                saved !== null &&
                is<FinalizeAt>(transfer.arrival) &&
                is<ReturnResult>(transfer.pending.reason)
            ) {
                const target = frame.homes.local(saved);
                if (frame.pendingResults.contains(target)) {
                    const previous = frame.type;
                    frame.type = frame.routine.variables[target].type;
                    const place = frame.add(new Reference(target));
                    frame.type = previous;
                    frame.emit(new Assign(place, held, "="));
                    installed = true;
                    held = place;
                }
            }
            const arm = frame.routine.child();
            frame.routine.enter(arm);
            enterCleanup(frame, source, transfer, null);
            frame.routine.leave();
            frame.routine.enter(prefix);
            emitGroup(frame, event, group, count, arm);
            frame.routine.leave();
        }
        if (binding !== null && shared !== null) {
            frame.homes.rebind(binding, shared);
        }
        if (frame.routine.blocks[prefix].nodes.len() === 0) {
            return held;
        }
        const result = held === null || count > 1 || installed ? held : holdResult(frame, local, held, mode);
        frame.routine.appendPrefix(prefix);
        return result;
    }
    frame.routine.leave();
    frame.routine.appendPrefix(prefix);
    return payload;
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
        const wait = rowAt(entry.at(i).context.waiting, 0);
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
        const outer = frame.type;
        frame.type = type;
        const initial = frame.add(new DefaultValue());
        frame.emit(new Declare(local, initial, false));
        frame.type = outer;
    }
}

export function openReader(frame: mut<Frame>): void {
    const selector = frame.temporary(new Type("uint"), "departure");
    frame.readers.push(new OpenReader(selector, frame.loops.len()));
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
        loopExit(frame, exit.loop, exit.breaking);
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
