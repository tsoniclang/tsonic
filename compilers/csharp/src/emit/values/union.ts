import { type Program } from "@program/rows/program";
import { flatten } from "./nested.js";
import { type Frame, discard, stableHome } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeTest, Cast } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { tagged, armTag, absence, sameStruct, nullablePayload } from "../../layout/union.js";
import { rowCount, rowAt } from "@platform/list";
import {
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
    ArmTest,
    Child,
    DefaultValue,
    Aggregate,
    Widening,
} from "../../tree/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import { writtenOf } from "../types/declared.js";
import { absent, deliverOptional, optionalForm } from "./optional.js";
import { Written } from "../../layout/scopes.js";
import { itemType, slotType } from "../../layout/typing.js";
import { optionalLoan, unionLoan } from "../../layout/loan.js";
import { optionalPayload } from "@program/types/type-contents";
import { kindNever } from "@types/domains/domains";
import { armOf } from "./place.js";
import { Type } from "../../tree/type.js";

export function presence(frame: mut<Frame>, value: uint32, present: boolean): uint32 {
    const native = frame.routine.expressionTypes[value];
    if (native.lentOptional) {
        return frame.add(new Syntax([`${present ? "!" : ""}global::Tsonic.Runtime.Absent.Is(in `, ")"], [value]));
    }
    if (native.optional) {
        return frame.add(new Syntax([present ? "" : "!", ".HasValue"], [value]));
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
    let result = new ArmTest(new Child(tagSource(frame, value)));
    for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
        result.tags.push(armTag(source.program, rowAt(node.types, i)));
    }
    return frame.add(move(result));
}

export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    const original = source.body.expression(node.value.expression).type;
    // A flow refinement changes the possible tags, not the borrowed payload.
    if (
        frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan" &&
        tagged(source.program, target) &&
        nullablePayload(source.program, target) === null
    ) {
        return value;
    }
    if (original.position !== target.position && sameStruct(source.program, original, target)) {
        return value;
    }
    return deliverValue(frame, source, original, target, value, frame.type);
}

// The destination has its own form: Maybe<V> for the field of a Map, uint? for a local beside it.
export function deliverValue(
    frame: mut<Frame>,
    source: Source,
    from: TypeId,
    to: TypeId,
    input: uint32,
    wanted: Type,
): uint32 {
    const nested = frame.routine.expressionTypes[input].nestedOptional;
    if (wanted.nestedOptional && !nested) {
        return nest(frame, source, from, to, input, wanted);
    }
    const value = nested && !wanted.nestedOptional ? flatten(frame, source, from, input) : input;
    if (optionalForm(wanted)) {
        const optional = deliverOptional(frame, source.program, from, to, value, wanted);
        if (optional !== null) {
            return optional;
        }
    }
    const type =
        wanted.keyword === "global::Tsonic.Runtime.UnionLoan"
            ? slotType(source.layout.shapes, frame.scopes, writtenOf(wanted, to))
            : wanted;
    const actual = frame.routine.expressionTypes[value];
    if (
        actual.keyword === "global::Tsonic.Runtime.UnionLoan" &&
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
    if (sameStruct(source.program, from, to) || source.program.types.kind(from).same(kindNever)) {
        return value;
    }
    const outer = frame.type;
    if (!tagged(source.program, to)) {
        if (!tagged(source.program, from)) {
            return value;
        }
        const projected = armOf(frame, source, value, to);
        frame.type = outer;
        return projected;
    }
    frame.type = type;
    let result: uint32;
    if (tagged(source.program, from)) {
        result =
            actual.optional || actual.lentOptional
                ? liftOptional(frame, source, from, to, value, type)
                : deliverArms(frame, source, from, to, value, type);
    } else {
        if (absence(source.program, from)) {
            const item: borrow<Expression> = frame.routine.expressions[value];
            if (!is<Literal | Reference | DefaultValue>(item)) {
                discard(frame, value);
            }
        }
        frame.variants.push(to);
        let aggregate = new Aggregate(type);
        aggregate.armIndex = armTag(source.program, from);
        aggregate.items.push(new Child(value));
        result = frame.add(move(aggregate));
    }
    frame.type = outer;
    return result;
}

export function unionRead(frame: mut<Frame>, source: Source, use: Use, input: uint32): uint32 {
    const value = flatten(frame, source, source.body.expression(use.expression).type, input);
    const native = frame.routine.expressionTypes[value];
    if (native.keyword === "global::Tsonic.Runtime.UnionLoan") {
        return value;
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
                        ` ? global::Tsonic.Runtime.UnionLoan.Of(${armTag(source.program, part)}U, global::Tsonic.Runtime.Loan.Snapshot(`,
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
        const tag = armTag(source.program, part);
        const scalar = slotType(source.layout.shapes, frame.scopes, new Written(null, part, 0)).scalar;
        const method = scalar ? "Scalar" : "Of";
        const begin = scalar ? "" : "global::Tsonic.Runtime.Loan.Snapshot(";
        const extract = native.nullableReference ? "!" : ".GetValueOrDefault()";
        const end = extract + (scalar ? ")" : "))");
        const result = frame.add(
            new Syntax(
                [
                    "(",
                    ` is not null ? global::Tsonic.Runtime.UnionLoan.${method}(${tag}U, ${begin}`,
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
        const whole = tagged(source.program, id);
        const tag = armTag(source.program, id);
        if (is<Reference>(original) && !original.constant && !native.scalar && !native.indirect) {
            const slot: uint32 = original.slot;
            stableHome(frame, slot);
        }
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (native.address) {
            const prefix = whole ? "From(" : `Of(${tag}U, `;
            result = frame.add(runtimeCall("UnionLoan", ["." + prefix, ")"], [value]));
        } else if (is<Reference>(item) && (item.constant || !frame.routine.variables[item.slot].backing.isEmpty())) {
            let descriptor = new Reference(item.slot);
            descriptor.constant = item.constant;
            if (whole) {
                descriptor.lend = true;
                const target = frame.type;
                frame.type = native;
                frame.type.address = true;
                const retained = frame.add(move(descriptor));
                frame.type = target;
                result = frame.add(runtimeCall("UnionLoan", [".From(", ")"], [retained]));
            } else {
                descriptor.arm = tag;
                result = frame.add(move(descriptor));
            }
        } else if (whole) {
            result = frame.add(runtimeCall("UnionLoan", [".Snapshot(", ")"], [value]));
        } else {
            const loan = frame.add(runtimeCall("Loan", [".Snapshot(", ")"], [value]));
            result = frame.add(runtimeCall("UnionLoan", [`.Of(${tag}U, `, ")"], [loan]));
        }
    }
    frame.type = outer;
    return result;
}

// The alternative of an optional value as the alternative of a union, and its absence as tag zero.
function liftOptional(
    frame: mut<Frame>,
    source: Source,
    selected: TypeId,
    target: TypeId,
    value: uint32,
    type: Type,
): uint32 {
    const program: borrow<Program> = source.program;
    const part = optionalPayload(program, selected);
    if (part === null) {
        throw new Error("Missing payload of an optional value");
    }
    const held = frame.keep(value);
    const native = frame.routine.expressionTypes[held];
    const outer = frame.type;
    frame.type = native.lentOptional
        ? slotType(source.layout.shapes, frame.scopes, new Written(null, part, 0))
        : optionalLoan(native);
    frame.type.lentOptional = false;
    const inside = native.lentOptional ? held : frame.add(new Syntax(["", ".Item"], [held]));
    frame.variants.push(target);
    frame.type = type;
    let aggregate = new Aggregate(type);
    aggregate.armIndex = armTag(program, part);
    aggregate.items.push(new Child(inside));
    let result = frame.add(move(aggregate));
    if (
        optionalPayload(program, target) !== null ||
        program.types.withoutAbsence(target).position !== target.position
    ) {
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

function deliverArms(
    frame: mut<Frame>,
    source: Source,
    selected: TypeId,
    target: TypeId,
    value: uint32,
    type: Type,
): uint32 {
    const outer = frame.type;
    frame.type = type;
    frame.variants.push(target);
    let input = value;
    if (frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan") {
        frame.variants.push(selected);
        frame.type = slotType(
            source.layout.shapes,
            frame.scopes,
            writtenOf(frame.routine.expressionTypes[value], selected),
        );
        input = frame.add(readUnion(frame.type.keyword, value));
        frame.type = type;
    }
    let arms = new Widening(new Child(input), type);
    arms.nullableSource = frame.routine.expressionTypes[input].nullable();
    for (let i: uint32 = 0; i < source.program.types.memberCount(selected); i += 1) {
        const member = source.program.types.member(selected, i);
        for (let j: uint32 = 0; j < source.program.types.memberCount(target); j += 1) {
            if (member.position === source.program.types.member(target, j).position) {
                arms.tags.push(armTag(source.program, member));
                break;
            }
        }
    }
    const result = frame.add(move(arms));
    frame.type = outer;
    return result;
}

// The same value with a second level of null, as an argument of such a class.
function nest(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32, wanted: Type): uint32 {
    const outer = frame.type;
    let result: uint32;
    if (absence(source.program, from)) {
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (!is<Literal | Reference | DefaultValue>(item)) {
            discard(frame, value);
        }
        frame.type = wanted;
        result = absent(frame, wanted);
    } else {
        const inside = itemType(source.layout.shapes, null, new Written(null, to, 0));
        frame.type = inside;
        const inner = deliverValue(frame, source, from, to, value, inside);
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
