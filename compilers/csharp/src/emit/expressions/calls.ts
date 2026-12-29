import { EnterCleanup } from "@program/targets/control/cleanup";
import { Path, type Event, type Outcome, type Departure } from "@program/targets/control/events";
import { Try, Assign, Declare, Evaluate, Raise } from "../../tree/statement.js";
import { Reference } from "../../tree/expression.js";
import { enterCleanup } from "../cleanup/entries.js";
import { outcomesAt } from "../frame/events.js";
import { lend } from "../../layout/loan.js";
import { BindingRef } from "@core/bodies/structure";
import type { Target } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceKey, ExternalKey, ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { DispatchSlot } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { applyChanges } from "../cleanup/ends.js";
import { eventAt } from "../frame/events.js";
import { mode } from "../frame/bindings.js";
import { Invoke, Child } from "../../tree/expression.js";
import { emitMachine } from "./machine.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Read, type Call, type ExpressionKind } from "@core/bodies/expressions";
import { type Invocation, Forward, Submissions } from "@program/targets/control/bodies";
import type { Location, Use, Suspension } from "@program/targets/control/events";

export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: uint32[]): void {
    const event = eventAt(source.body, call.handoff);
    applyChanges(frame, source, event.changes);
}

export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    kernel: Forward | Submissions | null,
): uint32 {
    const invocation: borrow<Invocation> = call.target;
    const target: borrow<Target> = invocation.target;
    const event = eventAt(source.body, call.invoke);
    if (is<MachineTarget>(target)) {
        const machine = emitMachine(frame, source, invocation, values, event);
        return invocation.fails ? protectedCall(frame, source, event, machine) : machine;
    }
    if (is<Submissions>(kernel)) {
        throw new Error("Device submission survived C# selection");
    }
    let code = new Invoke(0);
    let first: uint32 = 0;
    if (is<Forward>(kernel)) {
        code.method = kernel.number;
    } else if (is<Id<ExternalKey>>(target)) {
        code.native = true;
        code.method = target.position;
    } else if (is<Id<InstanceKey>>(target)) {
        code.method = source.layout.shapes.selected.facts.bodies.instance(target);
    } else if (is<Id<ClosureKey>>(target)) {
        code.method = source.layout.shapes.selected.facts.bodies.closure(target);
    } else if (is<DispatchSlot>(target)) {
        const receiver: borrow<Use | null> = call.receiver;
        if (receiver === null) {
            throw new Error("No receiver for selected dispatch");
        }
        code.method = source.body.expression(receiver.expression).type.position;
        code.slot = target.position;
        code.direct = false;
    } else {
        const callee: borrow<Use | null> = call.callee;
        if (callee === null) {
            throw new Error("A callable invocation requires a callee");
        }
        const expression = source.body.expression(callee.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        const root = is<Read>(node) ? node.root : null;
        const local = is<BindingRef>(root) ? frame.homes.functions.get(root.position) : null;
        if (local !== null) {
            code.method = local;
            code.lexical = true;
        } else {
            code.callee = new Child(values[0]);
            code.direct = false;
            code.method = expression.type.position;
        }
        first = 1;
    }
    code.retainsTask = invocation.retainsTask;
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        const value = values[first];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        code.modes.push(
            type.view ||
                is<DispatchSlot>(target) ||
                (receiver.mode.read() &&
                    !type.interior &&
                    (receiver.place === null ||
                        type.scalar ||
                        type.borrowed ||
                        type.union ||
                        type.keyword === "global::Tsonic.Runtime.Binding"))
                ? ""
                : mode(receiver.mode, type.interior),
        );
        first += 1;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        const value = values[first + i];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        const place: borrow<Location | null> = use.place;
        const byref = place !== null && is<BindingRef>(place.root) && lend(use, source.body.binding(place.root));
        code.modes.push(
            type.view || (use.mode.read() && (!byref || !type.interior || type.union))
                ? ""
                : mode(use.mode, type.interior),
        );
    }
    const value = frame.add(move(code));
    return invocation.fails ? protectedCall(frame, source, event, value) : value;
}

function protectedCall(frame: mut<Frame>, source: Source, event: Event, call: uint32): uint32 {
    if (!event.reachable) {
        return call;
    }
    const outcome: borrow<Outcome | null> = outcomesAt(event, frame.context).failed;
    if (!is<Path>(outcome)) {
        return call;
    }
    const departure: borrow<Departure> = outcome.transfer;
    const entry = rowAt(source.cleanup.entries, departure.entry.position);
    const route = entry.failure;
    if (!is<EnterCleanup>(route)) {
        return call;
    }
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    enterCleanup(frame, source, departure, null);
    if (frame.routine.blocks[handler].nodes.len() === 0) {
        frame.routine.leave();
        return call;
    }
    frame.emit(new Raise(null));
    frame.routine.leave();
    const body = frame.routine.child();
    const type = frame.routine.expressionTypes[call];
    let result = call;
    if (type.keyword === "void") {
        frame.routine.enter(body);
        frame.emit(new Evaluate(call));
        frame.performed = call;
    } else {
        const target = frame.temporary(type, "value");
        frame.emit(new Declare(target, null, false));
        result = frame.add(new Reference(target));
        frame.routine.enter(body);
        frame.emit(new Assign(result, call, "="));
    }
    frame.routine.leave();
    frame.emit(new Try(body, null, handler, null));
    return result;
}
