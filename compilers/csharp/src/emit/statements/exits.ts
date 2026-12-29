import { rowAt, rowCount, type List } from "@platform/list";
import { type StatementRef, Leave } from "@core/bodies/structure";
import { outcomesAt } from "../frame/events.js";
import { type Event, type Outcome, Path } from "@program/targets/control/events";
import { Finish, ReturnResult, Raise, Closing } from "@program/targets/control/events";
import { Return, Raise as Throw, Yield } from "../../tree/statement.js";
import { Reference } from "../../tree/expression.js";
import { enterCleanup } from "../cleanup/entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Departure, Transfer } from "@program/targets/control/events";

export function depart(frame: mut<Frame>, source: Source, departure: Departure): void {
    enterCleanup(frame, source, departure, null);
    arrive(frame, source, new Transfer(departure.entry, departure.pending, departure.arrival));
}

export function arrive(frame: mut<Frame>, source: Source, transfer: Transfer): void {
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
    id: StatementRef,
    payload: uint32 | null,
    mode: string,
): uint32 | null {
    const events: borrow<List<Event>> = source.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (event.reachable && is<Leave>(event.phase)) {
            const outcome: borrow<Outcome | null> = outcomesAt(event, frame.context).left;
            if (is<Path>(outcome)) {
                const prefix = frame.routine.child();
                frame.routine.enter(prefix);
                enterCleanup(frame, source, outcome.transfer, null);
                frame.routine.leave();
                if (frame.routine.blocks[prefix].nodes.len() === 0) {
                    return payload;
                }
                const result = payload === null ? null : frame.hold(payload, mode);
                frame.routine.appendPrefix(prefix);
                return result;
            }
        }
    }
    return payload;
}
