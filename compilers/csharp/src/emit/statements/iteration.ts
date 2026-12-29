import { completeAt } from "../cleanup/entries.js";
import type { Protocol } from "@core/bodies/statements";
import type { Outcome } from "@program/targets/control/events";
import { Cursor, Producer } from "@core/bodies/statements";
import { elementOf } from "../values/array.js";
import { Path, MoveValue } from "@program/targets/control/events";
import { writeUse } from "../expressions/expression.js";
import { suspend } from "../suspension/resume.js";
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
    completeAt(frame, source, loop.request);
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
    if (frame.routine.expressionTypes[value].address && !frame.routine.variables[home].mode.isEmpty()) {
        retainLocal(frame, home, value);
    } else {
        frame.emit(new Declare(home, value, false));
    }
    completeAt(frame, source, loop.deliver.point);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const at = eventAt(source.body, loop.exhausted);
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

export function retainLocal(frame: mut<Frame>, home: uint32, descriptor: uint32): void {
    const name = frame.routine.variables[home].name;
    frame.routine.variables[home].backing = name;
    frame.requests.runtime.addresses = true;
    frame.emit(new Declare(home, descriptor, false));
}

export function traversalElement(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    index: uint32,
): uint32 {
    const binding = source.body.binding(loop.item);
    const home = frame.homes.local(loop.item);
    const type = frame.routine.expressionTypes[collection];
    if (
        !binding.storage.suspended ||
        frame.routine.variables[home].mode.isEmpty() ||
        !type.inlineStorage.isEmpty() ||
        type.stackOnly ||
        type.listForm === "list"
    ) {
        frame.type = frame.routine.variables[home].type;
        return elementOf(frame, collection, index, is<MoveValue>(loop.deliver.access), binding.mode.mutable());
    }
    frame.type = frame.routine.variables[home].type;
    frame.type.address = true;
    const part = type.listForm === "array" ? "a[(int)i]" : "a.Element(i)";
    return frame.add(
        new Syntax(
            ["global::Tsonic.Runtime.Loan.Index(", ", (uint)", `, static (a, i) => ref ${part})`],
            [collection, index],
        ),
    );
}
