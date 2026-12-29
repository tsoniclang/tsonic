import type { Protocol } from "@core/bodies/statements";
import type { Outcome } from "@program/targets/control/events";
import { Cursor, Producer } from "@core/bodies/statements";
import { Path } from "@program/targets/control/events";
import { writeUse } from "../expressions/expression.js";
import { suspend } from "../suspension/resume.js";
import { applyChanges } from "../cleanup/ends.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { depart } from "./exits.js";
import { Syntax } from "../../tree/expression.js";
import { Declare, Evaluate } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Traversal } from "@core/bodies/statements";
import type { Use, ItemDelivery, Suspension } from "@program/targets/control/events";

export function request(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    producer: uint32,
): uint32 {
    applyChanges(frame, source, eventAt(source.body, loop.request).changes);
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const waiting: borrow<Suspension | null> = loop.waiting;
    if (is<Producer>(protocol) && waiting === null) {
        const name = frame.routine.variables[frame.homes.local(loop.item)].name;
        return frame.add(new Syntax(["", `.MoveNext(out var ${name})`], [producer]));
    }
    const request = is<Cursor<Use>>(protocol)
        ? writeUse(frame, source, protocol.advance)
        : frame.add(new Syntax(["", waiting === null ? ".MoveNext()" : ".MoveNextAsync()"], [producer]));
    return waiting === null ? request : suspend(frame, source, waiting, request, is<Cursor<Use>>(protocol));
}

export function deliver(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    const home = frame.homes.local(loop.item);
    frame.emit(new Declare(home, value, false));
    applyChanges(frame, source, eventAt(source.body, loop.deliver.point).changes);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const at = eventAt(source.body, loop.exhausted);
    applyChanges(frame, source, at.changes);
    if (at.reachable) {
        const outcome: borrow<Outcome | null> = outcomesAt(at, frame.context).exhausted;
        if (is<Path>(outcome)) {
            depart(frame, source, outcome.transfer);
        }
    }
}

export function close(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    const close: borrow<Use | null> = loop.close;
    if (close !== null) {
        const action = writeUse(frame, source, close);
        frame.emit(new Evaluate(action));
    } else if (is<Producer>(loop.protocol)) {
        const finish =
            loop.waiting === null
                ? frame.add(new Syntax(["", ".End()"], [value]))
                : frame.add(new Syntax(["await ", ".DisposeAsync()"], [value]));
        frame.emit(new Evaluate(finish));
    }
}
