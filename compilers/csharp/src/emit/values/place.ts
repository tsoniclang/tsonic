import { SharedField } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { ArmPath, type Component, FieldPath, SavedIndex } from "@program/targets/control/events";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import { type Flat, flatOf } from "../../layout/generic/flat.js";
import type { Generics } from "../../layout/generic/classes.js";
import { absence, memberTag, storedTag } from "../../layout/union.js";
import {
    ArmTest,
    Child,
    Conditional,
    type Expression,
    FieldAccess,
    Literal,
    loanPlace,
    MachineUnit,
    placeStep,
    Reference,
    runtimeCall,
    Syntax,
    typedSyntax,
} from "../../tree/expression.js";
import { discard, type Frame, loaded, loanContent, ordinaryLoan, stableHome } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { armSlot, fieldSlot, itemSlot, localType, writtenOf } from "../types/declared.js";
import { elementOf, ElementUse } from "./array.js";
import { constantValue } from "./symbolic.js";
import { reachable } from "./optional.js";
import { slotName, Type } from "../../tree/type.js";
import type { Shapes } from "../../layout/size.js";
import { named, slotType } from "../../layout/typing.js";
import { Scopes, Written } from "../../layout/scopes.js";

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
        return armOf(frame, source, base, part.type, owner);
    }
    if (is<SavedIndex>(part)) {
        const key = part.index;
        if (is<BindingRef>(key)) {
            const local = frame.homes.local(key);
            frame.type = frame.routine.variables[local].type;
            const held = frame.add(new Reference(local));
            return elementOf(frame, source, base, new ElementUse(held, part.type, false, true));
        }
        const index = constantValue(frame, source, key);
        const constant: borrow<Expression> = frame.routine.expressions[index];
        if (is<Literal>(constant)) {
            frame.routine.expressionTypes[index] = constant.type;
        }
        return elementOf(frame, source, base, new ElementUse(index, part.type, false, true));
    }
    if (frame.routine.expressionTypes[base].address) {
        let value = frame.routine.expressionTypes[base];
        value.address = false;
        value.cell = false;
        // A loan of a value has the type of that value, and a cell has the type of what is in it.
        const own = lendsItself(source, frame.scopes, value, part.type);
        frame.type = own ? value : itemSlot(source.layout.shapes, frame.scopes, value, part.type);
        return frame.add(placeStep(["", loanContent(frame.routine.expressionTypes[base])], [base]));
    }
    return base;
}

// Whether the step from a loan to its value ends there, and does not go on into the cell that the value is.
function lendsItself(source: Source, scopes: mut<Scopes>, value: Type, to: TypeId): boolean {
    const types: borrow<Types> = source.program.types;
    const whole = named(source.layout.shapes, scopes, writtenOf(value, to));
    return whole.scope === 0 ? whole.type.same(to) : types.carrier(whole.type) === null || types.carrier(to) !== null;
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

// An alternative as the body that has the union writes it: One<A>.
function namedArm(frame: mut<Frame>, source: Source, owner: Type, arm: TypeId, union: TypeId): Type {
    const shapes: borrow<Shapes> = source.layout.shapes;
    return owner.term === null
        ? localType(shapes, frame.scopes, arm)
        : armSlot(shapes, frame.scopes, writtenOf(owner, arm), arm, union);
}

// An alternative as the declaration of the union writes it: the Bad or the T of Opt<T>.
export function flatArm(frame: mut<Frame>, source: Source, receiver: uint32, flat: Flat, member: TypeId): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const loan = frame.routine.expressionTypes[receiver].unionLoan;
    const type = slotType(shapes, frame.scopes, new Written(member, flat.scope));
    frame.type = type;
    if (loan) {
        let step = placeStep(["", type.scalar ? ".Read" : ".As"], [receiver]);
        step.typeArgument = slotName(type);
        return frame.add(move(step));
    }
    const tag = memberTag(source.program, shapes.table.generics, flat.pattern, member);
    return frame.add(placeStep(["", `.Data.${shapes.table.payloads[tag]}`], [receiver]));
}

// x.Tag is UnionTag.Bad, and for the alternatives inside T also x.Tag is UnionTag.T && x.Data.t.Tag is UnionTag.Lost.
function flatTest(frame: mut<Frame>, source: Source, value: uint32, flat: Flat, arms: TypeId[]): uint32 {
    const program: borrow<Program> = source.program;
    const generics: borrow<Generics> = source.layout.shapes.table.generics;
    const held = frame.keep(value);
    let own = new ArmTest(new Child(held));
    let inside: TypeId[] = [];
    for (const arm of arms) {
        const member = flat.own(program, frame.scopes, arm);
        if (member === null) {
            inside.push(arm);
        } else {
            own.tags.push(memberTag(program, generics, flat.pattern, member));
        }
    }
    const tag = memberTag(program, generics, flat.pattern, flat.part);
    // The alternatives of T that the declaration also names itself stand under their own number.
    let whole = true;
    for (let i: uint32 = 0; i < program.types.memberCount(flat.union); i += 1) {
        const arm = program.types.member(flat.union, i);
        whole = whole && (contained(inside, arm) || flat.own(program, frame.scopes, arm) !== null);
    }
    if (inside.len() !== 0 && whole) {
        own.tags.push(tag);
    }
    frame.type = new Type("bool");
    if (inside.len() === 0 || whole) {
        return frame.add(move(own));
    }
    const first = own.tags.len() === 0 ? null : frame.add(move(own));
    let part = new ArmTest(new Child(held));
    part.tags.push(tag);
    const selected = frame.add(move(part));
    const place = flatArm(frame, source, held, flat, flat.part);
    const inner = armTest(frame, source, place, flat.union, inside);
    frame.type = new Type("bool");
    if (first === null) {
        return frame.add(new Syntax(["(", " && ", ")"], [selected, inner]));
    }
    return frame.add(new Syntax(["(", " || ", " && ", ")"], [first, selected, inner]));
}

function contained(arms: TypeId[], arm: TypeId): boolean {
    for (const row of arms) {
        if (row.same(arm)) {
            return true;
        }
    }
    return false;
}

// `union` is the type that the body has for the receiver.
export function armOf(frame: mut<Frame>, source: Source, receiver: uint32, arm: TypeId, union: TypeId): uint32 {
    const owner = frame.routine.expressionTypes[receiver];
    const flat = flatOf(source.layout.shapes, frame.scopes, owner);
    if (flat !== null) {
        const own = flat.own(source.program, frame.scopes, arm);
        const place = flatArm(frame, source, receiver, flat, own ?? flat.part);
        return own === null ? armOf(frame, source, place, arm, flat.union) : place;
    }
    const type = namedArm(frame, source, owner, arm, union);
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
    if (owner.only) {
        return frame.add(placeStep(["", ".Item"], [receiver]));
    }
    if (owner.unionLoan) {
        const spelling = slotName(type);
        const method = type.scalar ? "Read" : "As";
        let projection = placeStep(["", "." + method], [receiver]);
        projection.typeArgument = spelling;
        return frame.add(move(projection));
    }
    if (owner.variant) {
        const read = readOnly(frame, receiver);
        const types = `<${owner.keyword}, ${slotName(type)}>`;
        const method = `global::Tsonic.Runtime.Variant.${read ? "Read" : "Item"}${types}`;
        let step = placeStep([`${method}(${read ? "in" : "ref"} `, ")"], [receiver]);
        step.moved = `global::Tsonic.Runtime.Variant.Take${types}(ref `;
        return frame.add(move(step));
    }
    const tag = storedTag(source.layout.shapes, owner, union, arm);
    return frame.add(placeStep(["", `.Data.${source.layout.shapes.table.payloads[tag]}`], [receiver]));
}

// An optional value has one alternative beside null.
function optionalTest(frame: mut<Frame>, source: Source, value: uint32, arms: TypeId[]): uint32 {
    const native = frame.routine.expressionTypes[value];
    let empty = false;
    let some = false;
    for (const arm of arms) {
        empty = empty || absence(source.program, arm);
        some = some || !absence(source.program, arm);
    }
    frame.type = new Type("bool");
    if (empty === some) {
        return frame.add(new Syntax([empty ? "true" : "false"], []));
    }
    if (!native.optional) {
        return frame.add(new Syntax(["(", empty ? " is null)" : " is not null)"], [value]));
    }
    return frame.add(new Syntax([empty ? "(!" : "(", ".HasValue)"], [value]));
}

// Whether the value is one of these alternatives: x.Tag is 7U, or x.Holds<One<A>>() for a union without a family.
export function armTest(frame: mut<Frame>, source: Source, value: uint32, union: TypeId, arms: TypeId[]): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const native = frame.routine.expressionTypes[value];
    const outer = frame.type;
    const flat = flatOf(shapes, frame.scopes, native);
    let result: uint32;
    if (flat !== null) {
        result = flatTest(frame, source, value, flat, arms);
    } else if (native.optional || native.nullable()) {
        result = optionalTest(frame, source, value, arms);
    } else if (!native.variant && !native.byType) {
        let test = new ArmTest(new Child(value));
        for (const arm of arms) {
            test.tags.push(storedTag(shapes, native, union, arm));
        }
        result = frame.add(move(test));
    } else {
        const held = frame.keep(value);
        // `x.Tag == 0U` and a chain of tests stand in parentheses, so that `!` can come before them.
        const grouped = arms.len() !== 1 || absence(source.program, arms[0]);
        let texts: string[] = [];
        let reads: uint32[] = [];
        let text = grouped ? "(" : "";
        for (const arm of arms) {
            if (reads.len() !== 0) {
                text += " || ";
            }
            reads.push(held);
            if (absence(source.program, arm)) {
                texts.push(text);
                text = ".Tag == 0U";
                continue;
            }
            const name = slotName(namedArm(frame, source, native, arm, union));
            if (native.variant) {
                texts.push(`${text}global::Tsonic.Runtime.Variant.Is<${native.keyword}, ${name}>(in `);
                text = ")";
            } else {
                texts.push(text);
                text = `.Holds<${name}>()`;
            }
        }
        texts.push(grouped ? text + ")" : text);
        frame.type = new Type("bool");
        result = frame.add(new Syntax(move(texts), move(reads)));
    }
    frame.type = outer;
    return result;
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
    const target = localType(source.layout.shapes, frame.scopes, part.type);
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
        const closed = localType(source.layout.shapes, frame.scopes, arm);
        if (!tagged && closed.keyword !== native.keyword) {
            continue;
        }
        const item = tagged ? armOf(frame, source, base, arm, owner) : base;
        frame.requests.required.requireField(arm.position, field);
        frame.type = target;
        const current = fieldOf(frame, item, field);
        if (value === null) {
            value = current;
        } else {
            const condition = armTest(frame, source, base, owner, [arm]);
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
                const spelling = slotName(arm);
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
