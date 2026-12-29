import { nativeAt } from "../frame/events.js";
import { signalFailed } from "@program/targets/control/bodies";
import { stableHome } from "./expression.js";
import { retainLocal } from "../statements/iteration.js";
import { failAt, completeAt, completedAt } from "../cleanup/entries.js";
import { armType } from "../../layout/shape.js";
import { deliverValue, unionRead } from "../values/union.js";
import type { Fault } from "@types/domains/operators";
import type { Invocation } from "@program/targets/control/bodies";
import { CallSignature } from "@core/storage/signature";
import { Read, Call, Projection, Conditional, type ExpressionKind } from "@core/bodies/expressions";
import { Path, type Suspension, type Event } from "@program/targets/control/events";
import { BoundFailure } from "../../tree/expression.js";
import { mark, discard } from "../frame/frame.js";
import type { MeasuredLength } from "@program/targets/control/events";
import { extentOf } from "../values/array.js";
import { BindingRef, type Point } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { Lend, CopyValue, MoveValue, SelectOnly, Proven, TestOnly } from "@program/targets/control/events";
import { Variable } from "../../tree/routine.js";
import { Declare, Evaluate, If, Raise } from "../../tree/statement.js";
import { Reference, Syntax, type Expression } from "../../tree/expression.js";
import { projection, armOf } from "../values/place.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Location, type Use, BoundCheck } from "@program/targets/control/events";

export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    let value = root;
    const origin = place.root;
    let owner = is<BindingRef>(origin) ? source.body.binding(origin).type : source.program.constant(origin).type;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        value = projection(frame, source, part, value, owner);
        owner = part.type;
    }
    return value;
}

export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    if (is<SelectOnly>(use.access)) {
        return value;
    }
    const type = frame.routine.expressionTypes[value];
    if (is<Lend>(use.access)) {
        return value;
    }
    if (type.keyword === "global::Tsonic.Runtime.UnionLoan" && is<CopyValue>(use.access)) {
        const supplied = source.body.expression(use.expression).type;
        const owner = armType(source.layout.shapes, supplied);
        if (!owner.union) {
            return armOf(frame, source, value, supplied);
        }
        frame.type = owner;
        return frame.add(new Syntax([owner.keyword + ".Read(", ")"], [value]));
    }
    if (type.storage() && is<CopyValue>(use.access) && type.copyMethod()) {
        return frame.add(new Syntax(["", ".Copy()"], [value]));
    }
    if (type.storage() && is<MoveValue>(use.access) && use.place !== null) {
        return frame.add(new Syntax(["", ".Take()"], [value]));
    }
    return value;
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    let saved = use.save;
    if (saved === null && is<Lend>(use.access)) {
        const place: borrow<Location | null> = use.place;
        const expression = source.body.expression(use.expression);
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
        if (
            place !== null &&
            is<BindingRef>(place.root) &&
            rowCount(place.path) === 0 &&
            is<Call<Use, Invocation>>(node)
        ) {
            const signature = node.target.signature;
            const owner = source.body.binding(place.root);
            const type = frame.routine.expressionTypes[value];
            if (
                is<CallSignature>(signature) &&
                signature.content.owned() &&
                owner.mode.owned() &&
                owner.type.position === expression.type.position &&
                ((type.storage() && !type.plainCollection()) || source.layout.shapes.selected.facts.hasDuty(owner.type))
            ) {
                saved = place.root;
            }
        }
    }
    if (saved === null) {
        return value;
    }
    const index = frame.homes.local(saved);
    const actual: borrow<Expression> = frame.routine.expressions[value];
    if (is<Reference>(actual) && !actual.constant && actual.slot === index) {
        return value;
    }
    if (is<Reference>(actual) && !actual.constant && frame.homes.functions.containsKey(actual.slot)) {
        return value;
    }
    const destination = source.body.binding(saved);
    const input = frame.routine.expressionTypes[value];
    const keepSlice = input.view && !input.stackOnly && frame.routine.variables[index].type.view;
    const keepUnion = input.keyword === "global::Tsonic.Runtime.UnionLoan" && frame.routine.variables[index].type.union;
    if ((input.address || keepSlice || keepUnion) && !destination.mode.owned()) {
        const existing = frame.routine.variables[index];
        let descriptor = new Variable(input, "", existing.scope);
        descriptor.name = existing.name;
        descriptor.captured = existing.captured;
        descriptor.localStorage = false;
        frame.routine.variables[index] = descriptor;
    }
    const target = frame.routine.variables[index].type;
    let initial = value;
    if (target.keyword === "global::Tsonic.Runtime.UnionLoan") {
        initial = unionRead(frame, source, use, value);
    } else if (target.union && destination.mode.owned()) {
        const original = source.body.expression(use.expression).type;
        initial = deliverValue(frame, source, original, destination.type, value);
    }
    let declaration = new Declare(index, initial, false);
    const address = addressable(source, use);
    declaration.materialized = !address && frame.routine.variables[index].mode === "in ";
    if (
        address &&
        (destination.storage.suspended || destination.storage.captured || destination.storage.storedLoan) &&
        !frame.routine.variables[index].mode.isEmpty()
    ) {
        frame.type = target;
        frame.type.address = true;
        let home = "";
        const whole: borrow<Location | null> = use.wholeBacking;
        const place: borrow<Location | null> = whole !== null ? whole : use.place;
        if (
            whole !== null &&
            is<Call<Use, Invocation>>(source.body.expression(use.expression).kind) &&
            (!is<BindingRef>(whole.root) || whole.root.position !== saved.position)
        ) {
            discard(frame, initial);
            initial = location(frame, source, whole);
        }
        if (place !== null && is<BindingRef>(place.root)) {
            const root = frame.homes.local(place.root);
            stableHome(frame, root);
        }
        const operand: borrow<Expression> = frame.routine.expressions[initial];
        if (is<Reference>(operand) && !operand.constant) {
            const slot: uint32 = operand.slot;
            stableHome(frame, slot);
            home = frame.routine.variables[slot].backing;
        }
        const descriptor = !home.isEmpty()
            ? frame.add(new Syntax([home], []))
            : frame.add(new Syntax(["global::Tsonic.Runtime.Loan.Of(() => ref ", ")"], [initial]));
        retainLocal(frame, index, descriptor);
    } else {
        frame.emit(move(declaration));
    }
    frame.type = frame.routine.variables[index].type;
    return frame.add(new Reference(index));
}

export function checkBound(frame: mut<Frame>, source: Source, event: Event, index: uint32, length: uint32): void {
    nativeAt(frame, source, event, signalFailed);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (!event.reachable) {
        return;
    }
    if (is<BoundCheck>(check)) {
        if (is<Proven>(check.policy) || (!source.layout.test && is<TestOnly>(check.policy))) {
            return;
        }
    } else {
        const groups = source.cleanup.nativeGroups(event);
        let fails = false;
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            if (is<Path>(event.at(rowAt(groups, i).representative).failed)) {
                fails = true;
            }
        }
        if (!fails) {
            return;
        }
    }
    const op = !is<BoundCheck>(check) || check.inclusive ? " > (uint)" : " >= (uint)";
    const condition = frame.add(new Syntax(["(uint)", op, ""], [index, length]));
    const fault = frame.routine.child();
    frame.routine.enter(fault);
    frame.requests.runtime.faults = true;
    const at = mark(source.program, source.layout.sourceRoot, event.site);
    const error = frame.value(new BoundFailure(), at);
    failAt(frame, source, event);
    frame.emit(new Raise(error));
    frame.routine.leave();
    frame.emit(new If(condition, fault, null));
}

export function location(frame: mut<Frame>, source: Source, place: Location): uint32 {
    const root = place.root;
    if (is<BindingRef>(root)) {
        const index = frame.homes.local(root);
        const previous = frame.type;
        frame.type = frame.routine.variables[index].type;
        const value = frame.add(new Reference(index));
        const result = selectPlace(frame, source, place, value);
        frame.type = previous;
        return result;
    }
    let name = new Reference(source.program.constant(root).value.position);
    name.constant = true;
    const index = frame.add(move(name));
    return selectPlace(frame, source, place, index);
}

export function measured(frame: mut<Frame>, source: Source, length: MeasuredLength, receiver: uint32): uint32 {
    const home = frame.homes.local(length.binding);
    const value = extentOf(frame, receiver);
    frame.emit(new Declare(home, value, false));
    completeAt(frame, source, length.at);
    return frame.add(new Reference(home));
}

export function addressable(source: Source, use: Use): boolean {
    if (!is<Lend | SelectOnly>(use.access)) {
        return false;
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (is<Call<Use, Invocation>>(node)) {
        const signature = node.target.signature;
        return is<CallSignature>(signature) && !signature.content.owned();
    }
    return is<Read | Projection<Use> | Conditional<Use>>(node);
}

export function finishValue(
    frame: mut<Frame>,
    source: Source,
    at: Point | null,
    value: uint32,
    reference: string,
): uint32 {
    if (at === null) {
        return value;
    }
    const completes = completedAt(source, at);
    if (!completes) {
        return value;
    }
    const block = frame.routine.child();
    frame.routine.enter(block);
    completeAt(frame, source, at);
    frame.routine.leave();
    if (frame.routine.blocks[block].nodes.len() === 0) {
        return value;
    }
    const type = frame.routine.expressionTypes[value];
    let held = value;
    if (type.keyword === "void") {
        if (frame.performed === null || frame.performed !== value) {
            frame.emit(new Evaluate(value));
        }
        frame.performed = value;
    } else if (frame.resultHome !== null && reference.isEmpty()) {
        const local = frame.resultHome;
        frame.emit(new Declare(local, value, false));
        const previous = frame.type;
        frame.type = frame.routine.variables[local].type;
        held = frame.add(new Reference(local));
        frame.type = previous;
    } else {
        held = frame.hold(value, reference);
    }
    frame.routine.appendPrefix(block);
    return held;
}
