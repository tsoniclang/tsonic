import { reachable } from "./optional.js";
import { armSlot, fieldSlot, itemSlot, writtenOf } from "../types/declared.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { Id } from "@base/identity/id";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { elementOf, ElementUse } from "./array.js";
import { FieldPath, SavedIndex, ArmPath } from "@program/targets/control/events";
import { SharedField } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { armType } from "../../layout/typing.js";
import { discard, loaded, ordinaryLoan, stableHome } from "../frame/frame.js";
import { absence, storedTag } from "../../layout/union.js";
import {
    type Expression,
    Literal,
    MachineUnit,
    Reference,
    ArmTest,
    Child,
    placeStep,
    typedSyntax,
    loanPlace,
    Syntax,
    runtimeCall,
    FieldAccess,
    Conditional,
} from "../../tree/expression.js";
import { constantOperand } from "./constant.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Component } from "@program/targets/control/events";

export function projection(
    frame: mut<Frame>,
    source: Source,
    part: Component,
    receiver: uint32,
    owner: TypeId,
): uint32 {
    const base = is<FieldPath | SharedField | ArmPath | SavedIndex>(part) ? loaded(frame, receiver) : receiver;
    if (is<FieldPath>(part)) {
        const field = part.index;
        const native = frame.routine.expressionTypes[base];
        const target = fieldSlot(source.layout.shapes, frame.scopes, writtenOf(native, owner), field);
        frame.type = target;
        return fieldOf(frame, base, field);
    }
    if (is<SharedField>(part)) {
        return sharedField(frame, source, base, part, owner);
    }
    if (is<ArmPath>(part)) {
        return armOf(frame, source, base, part.type);
    }
    if (is<SavedIndex>(part)) {
        const key = part.index;
        const item = is<BindingRef>(key)
            ? new Reference(frame.homes.local(key))
            : constantOperand(source.layout.shapes, key);
        if (item === null) {
            throw new Error("No operand for a saved index");
        }
        if (is<Reference>(item)) {
            frame.type = frame.routine.variables[item.slot].type;
        } else if (is<Literal>(item)) {
            frame.type = item.type;
        } else {
            throw new Error("Expected an integral saved index");
        }
        const index = frame.add(move(item));
        return elementOf(frame, source, base, new ElementUse(index, part.type, false, true));
    }
    if (frame.routine.expressionTypes[base].address) {
        let value = frame.routine.expressionTypes[base];
        value.address = false;
        value.cell = false;
        // A loan of a value has the type of that value, and a cell has the type of what is in it.
        const closed = value.closed;
        const own = closed !== null && closed === part.type.position;
        frame.type = own ? value : itemSlot(source.layout.shapes, frame.scopes, value, part.type);
        return frame.add(placeStep(["", frame.routine.expressionTypes[base].cell ? ".value" : ".Value"], [base]));
    }
    return base;
}

export function fieldOf(frame: mut<Frame>, receiver: uint32, position: uint32): uint32 {
    const owner = frame.routine.expressionTypes[receiver];
    let base = receiver;
    if (owner.indirect) {
        let projection = placeStep(["", ".Data"], [receiver]);
        projection.typeArgument = owner.keyword;
        base = frame.add(move(projection));
    }
    return frame.add(new FieldAccess(base, owner.struct(), position));
}

// Value is the place to write, and C# copies the whole Maybe<T> before it gives that of a read-only one.
function readOnly(frame: Frame, value: uint32): boolean {
    let at = value;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (is<Reference>(row)) {
            return !row.constant && frame.routine.variables[row.slot].mode === "in ";
        }
        if (is<FieldAccess>(row)) {
            at = row.receiver;
        } else if (is<Syntax>(row) && row.projection && row.children.len() !== 0) {
            at = row.children[0];
        } else {
            return false;
        }
    }
}

export function armOf(frame: mut<Frame>, source: Source, receiver: uint32, arm: TypeId): uint32 {
    const owner = frame.routine.expressionTypes[receiver];
    const closed = owner.closed;
    const type =
        closed === null
            ? armType(source.layout.shapes, arm)
            : armSlot(source.layout.shapes, frame.scopes, writtenOf(owner, new Id<TypeRow>(closed)), arm);
    frame.type = type;
    if (absence(source.program, arm)) {
        if (!is<Reference>(frame.routine.expressions[receiver])) {
            discard(frame, receiver);
        }
        return frame.add(new Syntax(["default(byte)"], []));
    }
    if (owner.nullable()) {
        const extract = owner.nullableReference ? "!" : ".GetValueOrDefault()";
        return frame.add(placeStep(["", extract], [receiver]));
    }
    if (owner.lentOptional) {
        return frame.add(placeStep(["", ""], [receiver]));
    }
    if (owner.optional) {
        return frame.add(placeStep(["", readOnly(frame, receiver) ? ".Item" : ".Value"], [receiver]));
    }
    if (owner.unionLoan) {
        const spelling = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        const method = type.scalar ? "Read" : "As";
        let projection = placeStep(["", "." + method], [receiver]);
        projection.typeArgument = spelling;
        return frame.add(move(projection));
    }
    const tag = storedTag(source.layout.shapes, owner, arm, arm);
    return frame.add(placeStep(["", `.Data.${source.layout.shapes.table.payloads[tag]}`], [receiver]));
}

export function sharedField(
    frame: mut<Frame>,
    source: Source,
    receiver: uint32,
    part: SharedField,
    owner: TypeId,
): uint32 {
    const native = frame.routine.expressionTypes[receiver];
    const tagged = native.union || native.unionLoan;
    const target = armType(source.layout.shapes, part.type);
    let value: uint32 | null = null;
    let base = receiver;
    if (tagged && !is<Reference>(frame.routine.expressions[receiver])) {
        base =
            native.union && is<FieldAccess>(frame.routine.expressions[receiver])
                ? frame.hold(receiver, "ref ", frame.names)
                : frame.keep(receiver);
    }
    let i = rowCount(part.members);
    while (i !== 0) {
        i -= 1;
        const member = rowAt(part.members, i);
        const field = member.field;
        if (field === null) {
            continue;
        }
        const arm = member.type;
        const closed = armType(source.layout.shapes, arm);
        if (!tagged && closed.keyword !== native.keyword) {
            continue;
        }
        const item = tagged ? armOf(frame, source, base, arm) : base;
        frame.requests.required.requireField(arm.position, field);
        frame.type = target;
        const current = fieldOf(frame, item, field);
        if (value === null) {
            value = current;
        } else {
            const tag = storedTag(source.layout.shapes, native, owner, arm);
            let test = new ArmTest(new Child(base));
            test.tags.push(tag);
            const condition = frame.add(move(test));
            let selected = new Conditional(condition, current, value);
            selected.byRef = true;
            value = frame.add(move(selected));
        }
    }
    if (value === null) {
        throw new Error("No physical field in the selected union projection");
    }
    return value;
}

// Where the place of a loan starts: the expression that the static lambda gets, and the one index beside it.
class Origin implements ImplicitlyCopyable {
    readonly value: uint32;
    // The owner is a stored loan, so its place stands behind Value.
    readonly loan: boolean;
    // The expression in the path that the parameter of the lambda replaces.
    readonly replaced: uint32;
    readonly index: uint32 | null;

    constructor(value: uint32, loan: boolean, replaced: uint32, index: uint32 | null) {
        this.value = value;
        this.loan = loan;
        this.replaced = replaced;
        this.index = index;
    }
}

// A ref local cannot be captured. Its declaration then makes the loan of
// the same place, so the receiver and any index are still evaluated once.
function retainProjection(frame: mut<Frame>, slot: uint32): void {
    const home = frame.routine.variables[slot];
    if (home.mode.isEmpty() || !home.backing.isEmpty() || home.type.address || home.captured) {
        return;
    }
    const initial = home.rebound ? null : home.initial;
    if (initial === null) {
        return;
    }
    const source = withoutSteps(frame, initial);
    const start: borrow<Expression> = frame.routine.expressions[source];
    if (is<Reference>(start)) {
        // The whole value of another local, which then lives in a cell.
        if (start.constant || start.fields.len() !== 0) {
            return;
        }
        const owner: uint32 = start.slot;
        stableHome(frame, owner);
    } else if (!(is<Syntax>(start) && start.projection) && !is<FieldAccess>(start) && !blockElement(start)) {
        return;
    }
    const outer = frame.type;
    frame.type = home.type;
    frame.type.address = true;
    const descriptor = partLoan(frame, source);
    frame.type = outer;
    if (descriptor !== null) {
        frame.routine.variables[slot].descriptor = descriptor;
        frame.routine.variables[slot].backing = home.name;
        frame.requests.runtime.addresses = true;
    }
}

function blockElement(value: Expression): boolean {
    return is<MachineUnit>(value) && value.method.owner === "Block" && value.method.name === "Element";
}

function originOf(frame: mut<Frame>, value: uint32): Origin | null {
    let at = value;
    let index: uint32 | null = null;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (is<FieldAccess>(row)) {
            at = row.receiver;
            continue;
        }
        if (is<Reference>(row)) {
            const slot: uint32 = row.slot;
            if (row.constant || row.fields.len() !== 0) {
                return null;
            }
            retainProjection(frame, slot);
            const type = frame.routine.variables[slot].type;
            const backing = frame.routine.variables[slot].backing;
            if (!backing.isEmpty()) {
                return new Origin(frame.add(new Syntax([backing], [])), true, at, index);
            }
            return type.indirect || type.listForm === "array" ? new Origin(at, false, at, index) : null;
        }
        if (blockElement(row)) {
            // The machine operation already owns the evaluated block and index.
            frame.routine.expressionTypes[at].address = true;
            frame.routine.expressionTypes[at].refReturn = "";
            frame.requests.runtime.addresses = true;
            return new Origin(at, true, at, index);
        }
        if (!is<Syntax>(row) || !row.projection) {
            return null;
        }
        const base = row.children[0];
        const type = frame.routine.expressionTypes[base];
        if (row.children.len() === 1) {
            if (type.address && type.refReturn.isEmpty()) {
                return new Origin(ordinaryLoan(frame, base), true, at, index);
            }
            if (type.unionLoan) {
                const arm = frame.routine.expressionTypes[at];
                if (arm.scalar) {
                    return null;
                }
                const spelling = arm.indirect ? "global::Tsonic.Runtime.Owner" : arm.keyword;
                return new Origin(frame.add(loanPlace(base, spelling)), true, at, index);
            }
        } else {
            const key = row.children[1];
            const item: borrow<Expression> = frame.routine.expressions[key];
            if (!is<Literal>(item) && !(is<Reference>(item) && item.constant)) {
                if (index !== null) {
                    return null;
                }
                index = key;
            }
        }
        at = base;
    }
}

// The same path from the parameter of the static lambda.
function rebased(frame: mut<Frame>, value: uint32, origin: Origin): uint32 {
    frame.type = frame.routine.expressionTypes[value];
    if (value === origin.replaced) {
        return frame.add(new Syntax([origin.loan ? "place.Value" : "place"], []));
    }
    if (origin.index !== null && value === origin.index) {
        return frame.add(new Syntax(["at"], []));
    }
    const row: borrow<Expression> = frame.routine.expressions[value];
    if (is<FieldAccess>(row)) {
        const owner = row.owner;
        const field = row.field;
        const receiver = rebased(frame, row.receiver, origin);
        frame.type = frame.routine.expressionTypes[value];
        return frame.add(new FieldAccess(receiver, owner, field));
    }
    if (!is<Syntax>(row)) {
        return value;
    }
    const typeArgument = row.typeArgument;
    const qualifier = row.qualifier;
    const prefix = row.typePrefix;
    let parts: string[] = [];
    for (let i: uint32 = 0; i < row.parts.len(); i += 1) {
        parts.push(reachable(row.parts[i]));
    }
    let sources: uint32[] = [];
    for (let i: uint32 = 0; i < row.children.len(); i += 1) {
        sources.push(row.children[i]);
    }
    let children: uint32[] = [];
    for (const child of sources) {
        children.push(rebased(frame, child, origin));
    }
    frame.type = frame.routine.expressionTypes[value];
    let step = typedSyntax(prefix, qualifier, move(parts), move(children));
    step.typeArgument = typeArgument;
    return frame.add(move(step));
}

// The value of a lent optional stands at the same place, so a step to it writes nothing.
function withoutSteps(frame: Frame, place: uint32): uint32 {
    let at = place;
    while (true) {
        const row: borrow<Expression> = frame.routine.expressions[at];
        if (!is<Syntax>(row) || !row.projection || row.children.len() !== 1 || !row.parts.join("").isEmpty()) {
            return at;
        }
        at = row.children[0];
    }
}

// A static lambda gets the owner of the place as its argument, so the loan costs one object and no environment.
export function partLoan(frame: mut<Frame>, place: uint32): uint32 | null {
    const value = withoutSteps(frame, place);
    const outer = frame.type;
    const type = frame.routine.expressionTypes[value];
    if (type.address && type.cell) {
        return ordinaryLoan(frame, value);
    }
    const field: borrow<Expression> = frame.routine.expressions[value];
    if (is<FieldAccess>(field) && type.cell) {
        let direct = new FieldAccess(field.receiver, field.owner, field.field);
        direct.physical = true;
        frame.type = frame.routine.expressionTypes[value];
        const cell = frame.add(move(direct));
        frame.type.cell = false;
        frame.type.address = true;
        frame.requests.runtime.addresses = true;
        const descriptor = frame.add(runtimeCall("Loan", [".Of(", ")"], [cell]));
        frame.type = outer;
        return descriptor;
    }
    const origin = originOf(frame, value);
    if (origin === null) {
        return null;
    }
    if (value === origin.replaced) {
        frame.type = outer;
        return origin.loan ? origin.value : null;
    }
    const part = rebased(frame, value, origin);
    frame.type = outer;
    const index = origin.index;
    if (index !== null) {
        const owner = origin.loan ? ".Source, " : ", ";
        const convert = frame.routine.expressionTypes[index].keyword !== "uint";
        const start = convert ? owner + "(uint)(" : owner;
        const end = convert ? "), " : ", ";
        return frame.add(
            runtimeCall(
                "Loan",
                [".Index(", start, end + "static (place, at) => ref ", ")"],
                [origin.value, index, part],
            ),
        );
    }
    const form = origin.loan ? "Field(" : "From(";
    return frame.add(runtimeCall("Loan", ["." + form, ", static place => ref ", ")"], [origin.value, part]));
}
