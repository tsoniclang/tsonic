import { conditionRole, indexRole } from "@program/targets/selection/suggestions";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type End, EndValue, EndRange, EndOffer } from "@program/targets/control/cleanup";
import { BindingRef } from "@core/bodies/structure";
import { rowCount, type List, rowAt } from "@platform/list";
import { carrierWord, carrierBlock } from "@types/rows/carrier";
import { location } from "../expressions/places.js";
import { Negated, Syntax, Invoke, Child, Reference } from "../../tree/expression.js";
import { Evaluate, Declare, While, Assign, If } from "../../tree/statement.js";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { itemSlot } from "../types/declared.js";
import { ended } from "../values/transfer.js";
import { eventAt } from "../frame/events.js";
import type { Fault } from "@types/domains/operators";
import {
    BoundCheck,
    type Change,
    type Guard,
    Location,
    MeasuredLength,
    type SymbolicLiteral,
} from "@program/targets/control/events";
import { Type } from "../../tree/type.js";
import type { ConstantId } from "@core/storage/constant";
import { constantValue } from "../values/symbolic.js";

export function writeEnd(frame: mut<Frame>, source: Source, end: End): void {
    if (is<EndValue>(end)) {
        const root = end.value.root;
        if (
            is<BindingRef>(root) &&
            rowCount(end.value.path) === 0 &&
            frame.claimed !== null &&
            frame.claimed === root.position
        ) {
            return;
        }
        if (is<BindingRef>(root) && frame.homes.functions.containsKey(root.position)) {
            return;
        }
        const carrier = source.program.types.carrier(end.type);
        if (carrier !== null && carrierWord.same(carrier.kind)) {
            return;
        }
        const value = location(frame, source, end.value);
        const native = frame.routine.expressionTypes[value];
        const hook = end.hook;
        if (native.storage() || (carrier !== null && carrierBlock.same(carrier.kind))) {
            const released = ended(frame, native, value);
            frame.emit(new Evaluate(released));
        } else if (is<Id<ExternalKey>>(hook)) {
            let call = new Invoke(hook.position, source.program.external(hook).rules.effects.needsExecutor);
            call.native = true;
            call.arguments.push(new Child(value));
            call.modes.push("ref ");
            const released = frame.add(move(call));
            frame.emit(new Evaluate(released));
        }
        return;
    }
    if (is<EndRange>(end)) {
        endRange(frame, source, end);
        return;
    }
    const owner = is<EndOffer>(end) ? end.value : end.binding;
    if (frame.claimed !== null && frame.claimed === owner.position) {
        return;
    }
    const index = frame.homes.local(owner);
    const home = frame.routine.variables[index].type;
    const reference = frame.add(new Reference(index));
    const released = ended(frame, home, reference);
    frame.emit(new Evaluate(released));
}

function endRange(frame: mut<Frame>, source: Source, end: EndRange): void {
    const list = frame.homes.local(end.source);
    const value = frame.add(new Reference(list));
    const range = eventAt(source.body, end.bounds);
    const check: borrow<Fault | BoundCheck | null> = range.check;
    if (!is<BoundCheck>(check)) {
        throw new Error("Missing detached range bounds");
    }
    const high = bound(frame, source, check.length);
    const low = bound(frame, source, check.index);
    const cursor = frame.temporary(new Type("uint"), indexRole.names(null));
    frame.emit(new Declare(cursor, high, false));
    const index = frame.add(new Reference(cursor));
    const more = frame.add(new Syntax(["", " > ", ""], [index, low]));
    const block = frame.routine.child();
    frame.routine.enter(block);
    const type = itemSlot(source.layout.shapes, frame.scopes, frame.routine.variables[list].type, end.element);
    const caller = frame.routine.executor.isEmpty() ? "" : frame.routine.caller;
    const parts = type.endOf("$", caller).split("$");
    const call = frame.add(new Syntax([parts[0], "[(int)--", "]" + parts[1]], [value, index]));
    frame.emit(new Evaluate(call));
    frame.routine.leave();
    frame.emit(new While(more, block, false));
}

export function applyChanges(frame: mut<Frame>, source: Source, changes: List<Change>): void {
    let tests: (uint32 | null)[] = [];
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const unless = rowAt(changes, i).unless;
        if (unless === null) {
            tests.push(null);
        } else {
            const name = flag(frame, unless, false);
            const saved = frame.temporary(new Type("bool"), conditionRole.names(null));
            frame.emit(new Declare(saved, name, false));
            tests.push(saved);
        }
    }
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const guard = change.guard;
        const target = frame.add(new Reference(frame.guards[`${guard.scope.position}.${guard.position}`]));
        const value = frame.add(new Syntax([change.value ? "true" : "false"], []));
        const test = tests[i];
        if (test !== null) {
            const block = frame.routine.child();
            const local = frame.add(new Reference(test));
            const take = frame.add(new Negated(new Child(local)));
            frame.routine.enter(block);
            frame.emit(new Assign(target, value, "="));
            frame.routine.leave();
            frame.emit(new If(take, block, null));
        } else {
            frame.emit(new Assign(target, value, "="));
        }
    }
}

export function flag(frame: mut<Frame>, guard: Guard, snapshot: boolean): uint32 {
    const key = `${guard.scope.position}.${guard.position}`;
    const saved = frame.samples.get(key);
    const home = snapshot && saved !== null ? saved : frame.guards[key];
    return frame.add(new Reference(home));
}

function bound(
    frame: mut<Frame>,
    source: Source,
    input: Location | ConstantId | SymbolicLiteral | MeasuredLength,
): uint32 {
    if (is<MeasuredLength>(input)) {
        return frame.add(new Reference(frame.homes.local(input.binding)));
    }
    if (is<Location>(input)) {
        return location(frame, source, input);
    }
    return constantValue(frame, source, input);
}
