import type { ImplicitlyCopyable } from "@platform/core";
import { type Program } from "@program/rows/program";
import { flatten } from "./nested.js";
import { type Frame, discard, stableHome } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeTest, Cast } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { absence, memberTag, nullablePayload, sameStruct, storedTag, tagged, withAbsence } from "../../layout/union.js";
import { rowCount, rowAt } from "@platform/list";
import {
    ArmTest,
    Conditional,
    placeStep,
    type Expression,
    Reference,
    Syntax,
    Literal,
    TextLiteral,
    localLiteral,
    runtimeCall,
    readUnion,
    Child,
    DefaultValue,
    Negated,
    Aggregate,
    Widening,
} from "../../tree/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import { writtenOf } from "../types/declared.js";
import { absent, deliverOptional, optionalForm, Conversion } from "./optional.js";
import { Written } from "../../layout/scopes.js";
import { itemType, named, slotType } from "../../layout/typing.js";
import { entered } from "../../layout/generic/arguments.js";
import type { Generics } from "../../layout/generic/classes.js";
import { optionalLoan, unionLoan } from "../../layout/loan.js";
import { optionalPayload } from "@program/types/type-contents";
import { kindNever } from "@types/domains/domains";
import { type Flat, flatOf } from "../../layout/generic/flat.js";
import { armOf, armTest, flatArm } from "./place.js";
import { slotName, Type } from "../../tree/type.js";
import type { Shapes } from "../../layout/size.js";

export function presence(frame: mut<Frame>, value: uint32, present: boolean): uint32 {
    const native = frame.routine.expressionTypes[value];
    if (native.lentOptional) {
        const none = frame.add(new Syntax(["global::Tsonic.Runtime.Absent.Is(in ", ")"], [value]));
        return present ? frame.add(new Negated(new Child(none))) : none;
    }
    if (native.optional) {
        const some = frame.add(new Syntax(["", ".HasValue"], [value]));
        return present ? some : frame.add(new Negated(new Child(some)));
    }
    const nullable = native.nullable();
    const check = nullable ? (present ? " is not null" : " is null") : present ? ".Tag != 0U" : ".Tag == 0U";
    return frame.add(new Syntax(["", check], [value]));
}

export function tagSource(frame: Frame, value: uint32): uint32 {
    // The shared arm number survives a change in the set of possible arms.
    let subject = value;
    while (true) {
        const conversion: borrow<Expression> = frame.routine.expressions[subject];
        if (
            !is<Widening>(conversion) ||
            conversion.nullableSource ||
            conversion.destination === null ||
            conversion.destination.nullable() ||
            !is<Child>(conversion.source)
        ) {
            break;
        }
        subject = conversion.source.index;
    }
    return subject;
}

export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, input: uint32): uint32 {
    const id = source.body.expression(node.value.expression).type;
    const value = flatten(frame, source, id, input);
    if (!tagged(source.program, id)) {
        let match = false;
        for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
            if (rowAt(node.types, i).position === id.position) {
                match = true;
            }
        }
        const expression: borrow<Expression> = frame.routine.expressions[value];
        if (!is<Reference | Literal | TextLiteral>(expression)) {
            discard(frame, value);
        }
        return frame.add(localLiteral(new Type("bool"), 0, match ? 1 : 0));
    }
    if (optionalForm(frame.routine.expressionTypes[value])) {
        let empty = false;
        let present = false;
        for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
            const arm = rowAt(node.types, i);
            if (absence(source.program, arm)) {
                empty = true;
            } else {
                present = true;
            }
        }
        if (empty === present) {
            if (!is<Reference>(frame.routine.expressions[value])) {
                discard(frame, value);
            }
            return frame.add(localLiteral(new Type("bool"), 0, empty ? 1 : 0));
        }
        return presence(frame, value, present);
    }
    const subject = tagSource(frame, value);
    let arms: TypeId[] = [];
    for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
        arms.push(rowAt(node.types, i));
    }
    return armTest(frame, source, subject, id, arms);
}

export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    const original = source.body.expression(node.value.expression).type;
    // A flow refinement changes the possible tags, not the borrowed payload.
    if (
        frame.routine.expressionTypes[value].unionLoan &&
        tagged(source.program, target) &&
        nullablePayload(source.program, target) === null
    ) {
        return value;
    }
    if (original.position !== target.position && sameStruct(source.program, original, target)) {
        return value;
    }
    return deliverValue(frame, source, new Conversion(original, target), value, frame.type);
}

// The destination has its own form: Maybe<V> for the field of a Map, uint? for a local beside it.
export function deliverValue(
    frame: mut<Frame>,
    source: Source,
    types: Conversion,
    input: uint32,
    wanted: Type,
): uint32 {
    const from = types.from;
    const to = types.to;
    const nested = frame.routine.expressionTypes[input].nestedOptional;
    if (wanted.nestedOptional && !nested) {
        return nest(frame, source, types, input, wanted);
    }
    const value = nested && !wanted.nestedOptional ? flatten(frame, source, from, input) : input;
    const flat = flatOf(source.layout.shapes, frame.scopes, frame.routine.expressionTypes[value]);
    if (flat !== null && frame.routine.expressionTypes[value].keyword !== wanted.keyword) {
        return fromFlat(frame, source, types, new FlatValue(value, flat), wanted);
    }
    // An Only<Bad> gives its Bad first.
    if (optionalForm(wanted) && !frame.routine.expressionTypes[value].only) {
        const optional = deliverOptional(frame, source.program, types, value, wanted);
        if (optional !== null) {
            return optional;
        }
    }
    const given = frame.routine.expressionTypes[value];
    if (wanted.only !== given.only && !given.unionLoan && !source.program.types.kind(from).same(kindNever)) {
        return wanted.only
            ? onlyOf(frame, source, types, value, wanted)
            : insideOnly(frame, source, types, value, wanted);
    }
    const type = wanted.unionLoan ? slotType(source.layout.shapes, frame.scopes, writtenOf(wanted, to)) : wanted;
    const actual = frame.routine.expressionTypes[value];
    const inside = flatOf(source.layout.shapes, frame.scopes, type);
    if (inside !== null && actual.keyword !== type.keyword) {
        return intoFlat(frame, source, types, new FlatValue(value, inside), type);
    }
    if (actual.unionLoan && actual.byType && tagged(source.program, from) && tagged(source.program, to)) {
        // The loan of a union without a family names its alternatives by type.
        const outer = frame.type;
        const delivered = deliverEach(frame, source, types, value, type);
        frame.type = outer;
        return delivered;
    }
    if (
        actual.unionLoan &&
        tagged(source.program, to) &&
        (!tagged(source.program, from) || sameStruct(source.program, from, to))
    ) {
        const previous = frame.type;
        frame.type = type;
        frame.variants.push(to);
        const loaded = frame.add(readUnion(frame.type.keyword, value));
        frame.type = previous;
        return loaded;
    }
    if (actual.union !== type.union && !tagged(source.program, from) && !tagged(source.program, to)) {
        return asAlternative(frame, source, types, value, type);
    }
    if (sameStruct(source.program, from, to) || source.program.types.kind(from).same(kindNever)) {
        return value;
    }
    const outer = frame.type;
    if (!tagged(source.program, to)) {
        if (!tagged(source.program, from)) {
            return value;
        }
        const projected = armOf(frame, source, value, to, from);
        frame.type = outer;
        return projected;
    }
    frame.type = type;
    let result: uint32;
    if (tagged(source.program, from)) {
        result =
            actual.optional || actual.lentOptional
                ? liftOptional(frame, source, types, value, type)
                : deliverArms(frame, source, types, value, type);
    } else {
        if (absence(source.program, from)) {
            const item: borrow<Expression> = frame.routine.expressions[value];
            if (!is<Literal | Reference | DefaultValue>(item)) {
                discard(frame, value);
            }
        }
        if (type.variant) {
            const made = absence(source.program, from) ? emptyUnion(type) : madeVariant(frame, type, value);
            result = frame.add(move(made));
            frame.type = outer;
            return result;
        }
        frame.variants.push(to);
        let aggregate = new Aggregate(type);
        aggregate.armIndex = alternative(frame, source, types, value, type);
        aggregate.items.push(new Child(value));
        result = frame.add(move(aggregate));
    }
    frame.type = outer;
    return result;
}

// The value as a loan whose alternatives have the numbers of the wanted loan.
export function unionRead(frame: mut<Frame>, source: Source, use: Use, input: uint32, wanted: Type): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const own = source.body.expression(use.expression).type;
    let value = flatten(frame, source, own, input);
    const given = flatOf(shapes, frame.scopes, frame.routine.expressionTypes[value]);
    const formal = flatOf(shapes, frame.scopes, wanted);
    if (given !== null || formal !== null) {
        const struct = slotType(shapes, frame.scopes, writtenOf(wanted, own));
        if (frame.routine.expressionTypes[value].keyword !== struct.keyword) {
            value = deliverValue(frame, source, new Conversion(own, own), value, struct);
        }
    }
    const native = frame.routine.expressionTypes[value];
    if (native.unionLoan) {
        return renumbered(frame, source, source.body.expression(use.expression).type, value, wanted);
    }
    const saved = use.save;
    const id =
        saved !== null && (native.union || optionalForm(native))
            ? source.body.binding(saved).type
            : source.body.expression(use.expression).type;
    const outer = frame.type;
    frame.type = unionLoan(native);
    frame.requests.runtime.addresses = true;
    if (native.optional || native.lentOptional) {
        const part = optionalPayload(source.program, id);
        if (part === null) {
            throw new Error("Missing payload of an optional input");
        }
        const held = frame.keep(value);
        const inside = native.lentOptional ? "" : ".Value";
        const test = native.lentOptional ? "!global::Tsonic.Runtime.Absent.Is(in " : "(";
        const result = frame.add(
            new Syntax(
                [
                    "(" + test,
                    (native.lentOptional ? ")" : ".HasValue)") +
                        ` ? global::Tsonic.Runtime.UnionLoan.${placed(wanted, storedTag(shapes, wanted, id, part))}global::Tsonic.Runtime.Loan.Snapshot(`,
                    inside + ")) : default(global::Tsonic.Runtime.UnionLoan))",
                ],
                [held, held],
            ),
        );
        frame.type = outer;
        return result;
    }
    if (native.nullable()) {
        const part = optionalPayload(source.program, id);
        if (part === null) {
            throw new Error("Missing payload of a nullable input");
        }
        const held = frame.keep(value);
        const tag = storedTag(shapes, wanted, id, part);
        // A body that knows the type only as T reads the place of a T.
        const scalar = !wanted.byType && slotType(source.layout.shapes, frame.scopes, new Written(part, 0)).scalar;
        const method = scalar ? `Scalar(${tag}U, ` : placed(wanted, tag);
        const begin = scalar ? "" : "global::Tsonic.Runtime.Loan.Snapshot(";
        const extract = native.nullableReference ? "!" : ".GetValueOrDefault()";
        const end = extract + (scalar ? ")" : "))");
        const result = frame.add(
            new Syntax(
                [
                    "(",
                    ` is not null ? global::Tsonic.Runtime.UnionLoan.${method}${begin}`,
                    end + " : default(global::Tsonic.Runtime.UnionLoan))",
                ],
                [held, held],
            ),
        );
        frame.type = outer;
        return result;
    }
    const original: borrow<Expression> = frame.routine.expressions[value];
    let result: uint32;
    const empty = is<Aggregate>(original) && original.armIndex !== null && original.armIndex === 0;
    if (empty || absence(source.program, source.body.expression(use.expression).type)) {
        if (!empty && !is<Literal | Reference | DefaultValue>(original)) {
            discard(frame, value);
        }
        let absent = new DefaultValue();
        absent.keyword = frame.type.keyword;
        result = frame.add(absent);
    } else {
        const union = tagged(source.program, id) || native.only;
        const tag = storedTag(shapes, wanted, id, id);
        if (is<Reference>(original) && !original.constant && !native.scalar && !native.indirect) {
            const slot: uint32 = original.slot;
            stableHome(frame, slot);
        }
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (native.address) {
            const prefix = union ? "From(" : placed(wanted, tag);
            result = frame.add(runtimeCall("UnionLoan", ["." + prefix, ")"], [value]));
        } else if (is<Reference>(item) && (item.constant || !frame.routine.variables[item.slot].backing.isEmpty())) {
            let descriptor = new Reference(item.slot);
            descriptor.constant = item.constant;
            if (union || wanted.byType) {
                descriptor.lend = true;
                const target = frame.type;
                frame.type = native;
                frame.type.address = true;
                const retained = frame.add(move(descriptor));
                frame.type = target;
                result = frame.add(runtimeCall("UnionLoan", [union ? ".From(" : ".Any(", ")"], [retained]));
            } else {
                descriptor.arm = tag;
                result = frame.add(move(descriptor));
            }
        } else if (union) {
            result = frame.add(runtimeCall("UnionLoan", [".Snapshot(", ")"], [value]));
        } else {
            const loan = frame.add(runtimeCall("Loan", [".Snapshot(", ")"], [value]));
            result = frame.add(runtimeCall("UnionLoan", ["." + placed(wanted, tag), ")"], [loan]));
        }
    }
    frame.type = outer;
    return whole(source, id) ? renumbered(frame, source, id, result, wanted) : result;
}

// The loan of one alternative. One that is asked by type gives the alternatives of a T that is a union itself.
function placed(wanted: Type, tag: uint32): string {
    return wanted.byType ? "Any(" : `Of(${tag}U, `;
}

function whole(source: Source, id: TypeId): boolean {
    return tagged(source.program, id) && nullablePayload(source.program, id) === null;
}

// Two unions can number an alternative in different ways if one of them has two applications of a class. The loan keeps
// its place and takes the number of the wanted union. Of the applications of one class at most one changes its number.
function renumbered(frame: mut<Frame>, source: Source, id: TypeId, value: uint32, wanted: Type): uint32 {
    const program: borrow<Program> = source.program;
    const native = frame.routine.expressionTypes[value];
    const product = wanted.product;
    let result = value;
    if (product === null || product === (native.product ?? 0xffff_ffff)) {
        return result;
    }
    const outer = frame.type;
    const union = tagged(program, id);
    const count: uint32 = union ? program.types.memberCount(id) : 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const arm = union ? program.types.member(id, i) : id;
        if (native.byType) {
            if (!absence(program, arm)) {
                const name = slotName(itemType(source.layout.shapes, frame.scopes, writtenOf(native, arm)));
                const own = storedTag(source.layout.shapes, wanted, id, arm);
                frame.type = wanted;
                result = frame.add(new Syntax(["", `.Renumber<${name}>(${own}U)`], [result]));
            }
            continue;
        }
        const from = storedTag(source.layout.shapes, native, id, arm);
        const to = storedTag(source.layout.shapes, wanted, id, arm);
        if (from !== to) {
            frame.type = wanted;
            result = frame.add(new Syntax(["", `.Renumber(${from}U, ${to}U)`], [result]));
        }
    }
    frame.type = outer;
    return result;
}

// The alternative of an optional value as the alternative of a union, and its absence as tag zero.
function liftOptional(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, type: Type): uint32 {
    const program: borrow<Program> = source.program;
    const target = types.to;
    const part = optionalPayload(program, types.from);
    if (part === null) {
        throw new Error("Missing payload of an optional value");
    }
    const held = frame.keep(value);
    const native = frame.routine.expressionTypes[held];
    const outer = frame.type;
    frame.type = native.lentOptional
        ? slotType(source.layout.shapes, frame.scopes, new Written(part, 0))
        : optionalLoan(native);
    frame.type.lentOptional = false;
    const inside = native.lentOptional ? held : frame.add(new Syntax(["", ".Item"], [held]));
    frame.variants.push(target);
    frame.type = type;
    let aggregate = new Aggregate(type);
    aggregate.armIndex = storedTag(source.layout.shapes, type, target, part);
    aggregate.items.push(new Child(inside));
    let result = frame.add(move(aggregate));
    if (withAbsence(program, target)) {
        frame.type = new Type("bool");
        const test = presence(frame, held, true);
        frame.type = type;
        let none = new DefaultValue();
        none.keyword = type.keyword;
        const empty = frame.add(move(none));
        result = frame.add(new Conditional(test, result, empty));
    }
    frame.type = outer;
    return result;
}

function deliverArms(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, type: Type): uint32 {
    const selected = types.from;
    const target = types.to;
    const outer = frame.type;
    frame.type = type;
    frame.variants.push(target);
    let input = value;
    if (frame.routine.expressionTypes[value].unionLoan) {
        frame.variants.push(selected);
        frame.type = slotType(
            source.layout.shapes,
            frame.scopes,
            writtenOf(frame.routine.expressionTypes[value], selected),
        );
        input = frame.add(readUnion(frame.type.keyword, value));
        frame.type = type;
    }
    const read = frame.routine.expressionTypes[input];
    if (read.variant || type.variant) {
        const delivered = deliverEach(frame, source, types, input, type);
        frame.type = outer;
        return delivered;
    }
    let arms = new Widening(new Child(input), type);
    arms.nullableSource = frame.routine.expressionTypes[input].nullable();
    for (let i: uint32 = 0; i < source.program.types.memberCount(selected); i += 1) {
        const member = source.program.types.member(selected, i);
        for (let j: uint32 = 0; j < source.program.types.memberCount(target); j += 1) {
            if (member.position === source.program.types.member(target, j).position) {
                arms.tags.push(storedTag(source.layout.shapes, read, selected, member));
                arms.targets.push(storedTag(source.layout.shapes, type, target, member));
                break;
            }
        }
    }
    const result = frame.add(move(arms));
    frame.type = outer;
    return result;
}

function emptyUnion(type: Type): Expression {
    let none = new DefaultValue();
    none.keyword = type.keyword;
    return move(none);
}

function madeVariant(frame: Frame, type: Type, value: uint32): Expression {
    const arm = slotName(frame.routine.expressionTypes[value]);
    return new Syntax([`global::Tsonic.Runtime.Variant.Of<${type.keyword}, ${arm}>(`, ")"], [value]);
}

// One of the two structs is a parameter, and only its alternatives have names. Each one goes over by its type.
function deliverEach(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, type: Type): uint32 {
    const program: borrow<Program> = source.program;
    const held = frame.keep(value);
    let result = frame.add(emptyUnion(type));
    let first = !withAbsence(program, types.from);
    for (let i: uint32 = 0; i < program.types.memberCount(types.from); i += 1) {
        const arm = program.types.member(types.from, i);
        if (absence(program, arm)) {
            continue;
        }
        const item = armOf(frame, source, held, arm, types.from);
        const made = deliverValue(frame, source, new Conversion(arm, types.to), item, type);
        if (first) {
            result = made;
            first = false;
            continue;
        }
        frame.type = new Type("bool");
        const test = armTest(frame, source, held, types.from, [arm]);
        frame.type = type;
        result = frame.add(new Conditional(test, made, result));
    }
    return result;
}

// A value and the struct of a declaration that holds it, or that is made from it.
class FlatValue implements ImplicitlyCopyable {
    readonly value: uint32;
    readonly flat: Flat;

    constructor(value: uint32, flat: Flat) {
        this.value = value;
        this.flat = flat;
    }
}

// Opt<LostOrTorn> as the flat union of the caller: its Bad, or each alternative of its T.
function fromFlat(frame: mut<Frame>, source: Source, types: Conversion, row: FlatValue, wanted: Type): uint32 {
    const program: borrow<Program> = source.program;
    const generics: borrow<Generics> = source.layout.shapes.table.generics;
    const flat = row.flat;
    const outer = frame.type;
    const held = frame.keep(row.value);
    const inside = flatArm(frame, source, held, flat, flat.part);
    frame.type = wanted;
    let result = deliverValue(frame, source, new Conversion(flat.union, types.to), inside, wanted);
    for (let i: uint32 = 0; i < program.types.memberCount(types.from); i += 1) {
        const arm = program.types.member(types.from, i);
        const own = flat.own(program, frame.scopes, arm);
        if (own === null || !allows(program, types.to, arm)) {
            continue;
        }
        const item = absence(program, arm)
            ? frame.add(new Syntax(["default(byte)"], []))
            : flatArm(frame, source, held, flat, own);
        frame.type = wanted;
        const made = absence(program, arm)
            ? frame.add(emptyUnion(wanted))
            : deliverValue(frame, source, new Conversion(arm, types.to), item, wanted);
        frame.type = new Type("bool");
        let test = new ArmTest(new Child(held));
        test.tags.push(memberTag(program, generics, flat.pattern, own));
        const selected = frame.add(move(test));
        frame.type = wanted;
        result = frame.add(new Conditional(selected, made, result));
    }
    frame.type = outer;
    return result;
}

function allows(program: Program, union: TypeId, arm: TypeId): boolean {
    for (let i: uint32 = 0; tagged(program, union) && i < program.types.memberCount(union); i += 1) {
        if (program.types.member(union, i).same(arm)) {
            return true;
        }
    }
    return union.same(arm);
}

// The other way: a flat value as the argument of the generic body. A Bad inside T becomes the Bad of the declaration.
function intoFlat(frame: mut<Frame>, source: Source, types: Conversion, row: FlatValue, wanted: Type): uint32 {
    const program: borrow<Program> = source.program;
    const outer = frame.type;
    const union = tagged(program, types.from);
    const held = union ? frame.keep(row.value) : row.value;
    let result: uint32 | null = null;
    for (let i: uint32 = 0; i < (union ? program.types.memberCount(types.from) : 1); i += 1) {
        const arm = union ? program.types.member(types.from, i) : types.from;
        const made = flatItem(frame, source, types, new FlatValue(held, row.flat), arm, wanted);
        if (result === null) {
            result = made;
            continue;
        }
        frame.type = new Type("bool");
        const test = armTest(frame, source, held, types.from, [arm]);
        frame.type = wanted;
        result = frame.add(new Conditional(test, made, result));
    }
    frame.type = outer;
    return result ?? held;
}

function flatItem(
    frame: mut<Frame>,
    source: Source,
    types: Conversion,
    row: FlatValue,
    arm: TypeId,
    wanted: Type,
): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = source.program;
    const flat = row.flat;
    const own = flat.own(program, frame.scopes, arm);
    if (own !== null && absence(program, arm)) {
        frame.type = wanted;
        return frame.add(emptyUnion(wanted));
    }
    let item = tagged(program, types.from) ? armOf(frame, source, row.value, arm, types.from) : row.value;
    if (own === null) {
        const inner = slotType(shapes, frame.scopes, new Written(flat.part, flat.scope));
        frame.type = inner;
        item = deliverValue(frame, source, new Conversion(arm, flat.union), item, inner);
    }
    frame.type = wanted;
    frame.variants.push(types.to);
    let aggregate = new Aggregate(wanted);
    aggregate.armIndex = memberTag(program, shapes.table.generics, flat.pattern, own ?? flat.part);
    aggregate.items.push(new Child(item));
    return frame.add(move(aggregate));
}

// The same value with a second level of null, as an argument of such a class.
function nest(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, wanted: Type): uint32 {
    const outer = frame.type;
    let result: uint32;
    if (absence(source.program, types.from)) {
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (!is<Literal | Reference | DefaultValue>(item)) {
            discard(frame, value);
        }
        frame.type = wanted;
        result = absent(frame, wanted);
    } else {
        const inside = itemType(source.layout.shapes, frame.scopes, new Written(types.to, 0));
        frame.type = inside;
        const inner = deliverValue(frame, source, types, value, inside);
        const held = frame.keep(inner);
        frame.type = new Type("bool");
        const test = presence(frame, held, true);
        frame.type = wanted;
        frame.type.address = false;
        frame.type.refReturn = "";
        if (wanted.lentOptional) {
            const none = ` : ref global::Tsonic.Runtime.Absent.Of<${wanted.keyword}>())`;
            result = frame.add(placeStep(["(", " ? ref ", none], [test, held]));
        } else {
            const none = `) : default(${wanted.keyword}))`;
            result = frame.add(new Syntax(["(", ` ? new ${wanted.keyword}(`, none], [test, held]));
        }
    }
    frame.type = outer;
    return result;
}

// The number of the alternative that a value becomes. In One<T> | One<uint32> the declared types decide, because T can be
// uint32 in the application that the writer reads.
function alternative(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, wanted: Type): uint32 {
    const shapes: borrow<Shapes> = source.layout.shapes;
    const program: borrow<Program> = shapes.program;
    const generics: borrow<Generics> = shapes.table.generics;
    const actual = frame.routine.expressionTypes[value];
    const union = named(shapes, frame.scopes, writtenOf(wanted, types.to));
    if (actual.term !== null && generics.form(union.type) !== null && tagged(program, union.type)) {
        const own = writtenOf(actual, types.from);
        const scope = entered(shapes, frame.scopes, union);
        const pattern = generics.pattern(union.type);
        for (let i: uint32 = 0; i < program.types.memberCount(pattern); i += 1) {
            const member = program.types.member(pattern, i);
            if (frame.scopes.equal(program, new Written(member, scope), own)) {
                return memberTag(program, generics, pattern, member);
            }
        }
    }
    return storedTag(shapes, wanted, types.to, types.from);
}

// A caller whose arguments leave one alternative gives Only<Bad> for the union: new Only<Bad>(value).
function onlyOf(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, wanted: Type): uint32 {
    const outer = frame.type;
    frame.type = wanted;
    let result: uint32;
    if (absence(source.program, types.from)) {
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (!is<Literal | Reference | DefaultValue>(item)) {
            discard(frame, value);
        }
        result = frame.add(emptyUnion(wanted));
    } else {
        const part = optionalPayload(source.program, types.from);
        const make = `new ${wanted.keyword}(`;
        if (part === null) {
            result = frame.add(new Syntax([make, ")"], [value]));
        } else {
            const held = frame.keep(value);
            frame.type = new Type("bool");
            const test = presence(frame, held, true);
            const item = armOf(frame, source, held, part, types.from);
            frame.type = wanted;
            const made = frame.add(new Syntax([make, ")"], [item]));
            const none = frame.add(emptyUnion(wanted));
            result = frame.add(new Conditional(test, made, none));
        }
    }
    frame.type = outer;
    return result;
}

// The Bad of an Only<Bad>, or null if it is empty.
function insideOnly(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, wanted: Type): uint32 {
    const outer = frame.type;
    const part = optionalPayload(source.program, types.from);
    const held = part === null ? value : frame.keep(value);
    const item = armOf(frame, source, held, part ?? types.from, types.from);
    let result = item;
    if (part !== null) {
        const present = deliverValue(frame, source, new Conversion(part, types.to), item, wanted);
        frame.type = new Type("bool");
        const test = frame.add(new Syntax(["(", ".Tag != 0U)"], [held]));
        frame.type = wanted;
        const none = frame.add(emptyUnion(wanted));
        result = frame.add(new Conditional(test, present, none));
    }
    frame.type = outer;
    return result;
}

// For T = Bad the union T | Bad is the type Bad, and the generic struct still has both alternatives. A caller with a Bad
// makes the struct from it, and it takes the Bad out of a result.
function asAlternative(frame: mut<Frame>, source: Source, types: Conversion, value: uint32, wanted: Type): uint32 {
    const actual = frame.routine.expressionTypes[value];
    if (
        actual.unionLoan ||
        absence(source.program, types.from) ||
        source.program.types.kind(types.from).same(kindNever)
    ) {
        return value;
    }
    const outer = frame.type;
    if (actual.union) {
        const part = armOf(frame, source, value, types.to, types.from);
        frame.type = outer;
        return part;
    }
    frame.type = wanted;
    let aggregate = new Aggregate(wanted);
    aggregate.armIndex = alternative(frame, source, types, value, wanted);
    aggregate.items.push(new Child(value));
    const result = frame.add(move(aggregate));
    frame.type = outer;
    return result;
}
