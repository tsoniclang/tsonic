import { type Frame, discard, stableHome } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeTest, Cast } from "@core/bodies/expressions";
import { Lend, type Use } from "@program/targets/control/events";
import { tagged, armTag, absence, sameStruct } from "../../layout/union.js";
import { rowCount, rowAt } from "@platform/list";
import {
    type Expression,
    Reference,
    FieldAccess,
    CheckedElement,
    Literal,
    TextLiteral,
    Syntax,
    runtimeCall,
    readUnion,
    ArmTest,
    Child,
    DefaultValue,
    Aggregate,
    Widening,
} from "../../tree/expression.js";
import type { BindingRef } from "@core/bodies/structure";
import { Variable } from "../../tree/routine.js";
import { retainedLoan } from "../../layout/loan.js";
import type { TypeId } from "@types/rows/type-rows";
import { armType } from "../../layout/shape.js";
import { kindNever } from "@types/domains/domains";
import { armOf } from "./place.js";
import { Type } from "../../tree/type.js";

export function tagSource(frame: Frame, value: uint32): uint32 {
    // The shared arm number survives a change in the set of possible arms.
    let subject = value;
    while (true) {
        const conversion: borrow<Expression> = frame.routine.expressions[subject];
        if (!is<Widening>(conversion) || conversion.destination === null || !is<Child>(conversion.source)) {
            break;
        }
        subject = conversion.source.index;
    }
    return subject;
}

export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    const id = source.body.expression(node.value.expression).type;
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
        return frame.add(new Syntax([match ? "true" : "false"], []));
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
        tagged(source.program, target)
    ) {
        return value;
    }
    if (original.position !== target.position && sameStruct(source.program, original, target)) {
        return value;
    }
    return deliverValue(frame, source, original, target, value);
}

export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    if (
        sameStruct(source.program, from, to) &&
        frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan" &&
        tagged(source.program, to)
    ) {
        const previous = frame.type;
        frame.type = armType(source.layout.shapes, to);
        frame.variants.push(to);
        const loaded = frame.add(readUnion(frame.type.keyword, value));
        frame.type = previous;
        return loaded;
    }
    if (sameStruct(source.program, from, to) || source.program.types.kind(from).same(kindNever)) {
        return value;
    }
    const outer = frame.type;
    const type = armType(source.layout.shapes, to);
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
        result = deliverArms(frame, source, from, to, value);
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

export function confinedUnion(source: Source, use: Use, local: BindingRef): boolean {
    const binding = source.body.binding(local);
    return (
        use.save === null &&
        use.place !== null &&
        is<Lend>(use.access) &&
        binding.mode.read() &&
        !binding.mutable &&
        !retainedLoan(binding.storage) &&
        !binding.storage.escapes &&
        !binding.storage.requiresBacking
    );
}

export function bindUnionLocal(frame: mut<Frame>, source: Source, value: uint32, local: BindingRef): boolean {
    const binding = source.body.binding(local);
    const type = frame.routine.expressionTypes[value];
    const place: borrow<Expression> = frame.routine.expressions[value];
    if (
        !type.union ||
        type.keyword !== armType(source.layout.shapes, binding.type).keyword ||
        !(
            is<Reference | FieldAccess | CheckedElement>(place) ||
            (is<Syntax>(place) && place.projection && place.children.len() === 2)
        )
    ) {
        return false;
    }
    const slot = frame.homes.local(local);
    let reference = new Variable(type, "in ", binding.scope.position);
    reference.name = frame.routine.variables[slot].name;
    frame.routine.variables[slot] = reference;
    return true;
}

export function unionRead(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const native = frame.routine.expressionTypes[value];
    if (native.keyword === "global::Tsonic.Runtime.UnionLoan") {
        return value;
    }
    const saved = use.save;
    const id =
        saved !== null && native.union ? source.body.binding(saved).type : source.body.expression(use.expression).type;
    const outer = frame.type;
    frame.type = new Type("global::Tsonic.Runtime.UnionLoan");
    frame.requests.runtime.addresses = true;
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
            } else {
                descriptor.arm = tag;
            }
            result = frame.add(move(descriptor));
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

function deliverArms(frame: mut<Frame>, source: Source, selected: TypeId, target: TypeId, value: uint32): uint32 {
    const outer = frame.type;
    const type = armType(source.layout.shapes, target);
    frame.type = type;
    frame.variants.push(target);
    let input = value;
    if (frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan") {
        frame.variants.push(selected);
        frame.type = armType(source.layout.shapes, selected);
        input = frame.add(readUnion(frame.type.keyword, value));
        frame.type = type;
    }
    let arms = new Widening(new Child(input), type);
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
