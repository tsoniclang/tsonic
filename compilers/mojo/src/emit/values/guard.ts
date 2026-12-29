import { type borrow, type uint32, Error, type mut } from "@platform/core";
import type { Context, FinalizeAt, Pending } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { sameNode, type Point } from "@core/bodies/structure";
import { Assign } from "../../tree/statement.js";
import { eventAt } from "../frame/events.js";
import { integer, type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { arrive, loopJump } from "../statements/exits.js";
import { movedOut, followed } from "../slots/moved.js";
import { save } from "../expressions/places.js";

export function preserve(
    reading: Reading,
    frame: mut<Frame>,
    arrival: FinalizeAt,
    pending: Pending,
    failure: ExpressionId | null,
): boolean {
    const route = frame.route;
    if (route === null || !sameNode(route.target, arrival.body)) {
        return false;
    }
    const payload = pending.payload;
    if (payload !== null) {
        const input = failure ?? frame.local(payload);
        const type = reading.body.binding(payload).type;
        const held =
            pending.mode.owned() && followed(frame.link.tree, input) ? movedOut(frame.link, type, input) : input;
        save(reading, frame, payload, held);
    }
    const context = integer(frame.link.tree, arrival.context + 1);
    frame.statement(new Assign(route.selector, context));
    loopJump(frame, route.boundary, false);
    return true;
}

export function restore(reading: Reading, frame: mut<Frame>, enter: Point, index: uint32): void {
    const event = eventAt(reading.body, enter);
    const context: borrow<Context> = event.at(index).context;
    if (rowCount(context.waiting) === 0) {
        throw new Error("No waiting transfer at the selected finalizer");
    }
    const active = rowAt(context.waiting, 0);
    if (rowCount(active.resume) === 0) {
        throw new Error("Missing finalizer destination");
    }
    arrive(reading, frame, rowAt(active.resume, 0), active.pending, null);
}
