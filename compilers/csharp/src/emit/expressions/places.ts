import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { Lend, CopyValue, MoveValue, SelectOnly, Proven, TestOnly } from "@program/targets/control/events";
import { Declare, If, Raise } from "../../tree/statement.js";
import { Reference, Syntax } from "../../tree/expression.js";
import { projection } from "../values/place.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Location, Use, BoundCheck } from "@program/targets/control/events";

export function selectPlace(frame: mut<Frame>, source: Source, place: Location, root: uint32): uint32 {
    let value = root;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        value = projection(frame, source, rowAt(place.path, i), value);
    }
    return value;
}

export function observe(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    if (is<SelectOnly>(use.access)) {
        return value;
    }
    const type = frame.routine.expressionTypes[value];
    if (is<Lend>(use.access)) {
        if (type.union && use.mode.read()) {
            return frame.add(new Syntax(["global::Tsonic.Runtime.UnionLoan.From(", ")"], [value]));
        }
        return value;
    }
    if (type.storage() && is<CopyValue>(use.access) && type.copyMethod()) {
        return frame.add(new Syntax([`${type.keyword}.Copy(in `, ")"], [value]));
    }
    if (type.storage() && is<MoveValue>(use.access) && use.place !== null) {
        return frame.add(new Syntax([`${type.keyword}.Take(ref `, ")"], [value]));
    }
    return value;
}

export function save(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const saved = use.save;
    if (saved === null) {
        return value;
    }
    const index = frame.homes.local(saved);
    frame.emit(new Declare(index, value, false));
    return frame.add(new Reference(index));
}

export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    index: uint32,
    length: uint32,
): void {
    if (is<Proven>(check.policy) || is<TestOnly>(check.policy)) {
        return;
    }
    const op = check.inclusive ? " > (uint)" : " >= (uint)";
    const condition = frame.add(new Syntax(["(uint)", op, ""], [index, length]));
    const fault = frame.routine.child();
    frame.routine.enter(fault);
    const error = frame.add(new Syntax(["new global::System.IndexOutOfRangeException()"], []));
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
    let name = new Reference(root.position);
    name.constant = true;
    const index = frame.add(move(name));
    return selectPlace(frame, source, place, index);
}
