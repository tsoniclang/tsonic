import { signalExhausted } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import type { Storage } from "@program/targets/control/bodies";
import { Variable } from "../../tree/routine.js";
import { completeAt } from "../cleanup/entries.js";
import type { Protocol } from "@core/bodies/statements";
import type { Outcome } from "@program/targets/control/events";
import { Cursor, Producer } from "@core/bodies/statements";
import { elementOf } from "../values/array.js";
import { Path, MoveValue } from "@program/targets/control/events";
import { writeUse } from "../expressions/expression.js";
import { suspend } from "../suspension/resume.js";
import { eventAt, emitGroup, handled } from "../frame/events.js";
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
        const groups = source.cleanup.nativeGroups(at);
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            const group = rowAt(groups, i);
            const outcome: borrow<Outcome | null> = at.at(group.representative).exhausted;
            handled(frame, at, group, signalExhausted, outcome);
            if (is<Path>(outcome)) {
                const block = frame.routine.child();
                frame.routine.enter(block);
                depart(frame, source, outcome.transfer);
                frame.routine.leave();
                emitGroup(frame, at, group, rowCount(groups), block);
            }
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

export function traversalSource(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
): uint32 {
    const saved = loop.source.save;
    if (saved !== null && loop.deliver.sourceUnchanged) {
        const storage: borrow<Storage> = source.body.binding(saved).storage;
        const slot = frame.homes.local(saved);
        const previous = frame.routine.variables[slot];
        if (
            storage.suspended &&
            !storage.addressRequired &&
            previous.mode === "in " &&
            (previous.type.block || previous.type.view || !previous.type.listForm.isEmpty())
        ) {
            let descriptor = new Variable(previous.type, "", previous.scope);
            descriptor.name = previous.name;
            descriptor.localStorage = false;
            frame.routine.variables[slot] = descriptor;
        }
    }
    return writeUse(frame, source, loop.source);
}
