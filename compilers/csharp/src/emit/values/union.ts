import { finishValue } from "../expressions/places.js";
import { completeAt } from "../cleanup/entries.js";
import { Type } from "../../tree/type.js";
import { armOf } from "./place.js";
import { kindNever } from "@types/domains/domains";
import { armType } from "../../layout/shape.js";
import { absence } from "../../layout/union.js";
import { writeUse, writeInto, stableHome, finishNever } from "../expressions/expression.js";
import { discard } from "../frame/frame.js";
import { Declare, Assign, If } from "../../tree/statement.js";
import { Conditional, Syntax, Reference, type Expression, Literal, TextLiteral } from "../../tree/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { armTag, tagged } from "../../layout/union.js";
import { Aggregate, ArmTest, Child, DefaultValue, Widening } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, Coalesce, TypeTest } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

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
    let result = new ArmTest(new Child(value));
    for (let i: uint32 = 0; i < rowCount(node.types); i += 1) {
        result.tags.push(armTag(source.program, rowAt(node.types, i)));
    }
    return frame.add(move(result));
}

export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    const original = source.body.expression(node.value.expression).type;
    if (original.position !== target.position && tagged(source.program, original) && tagged(source.program, target)) {
        return deliverArms(frame, source, original, target, value);
    }
    return deliverValue(frame, source, original, target, value);
}

export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    if (
        from.position === to.position &&
        frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan" &&
        tagged(source.program, to)
    ) {
        const previous = frame.type;
        frame.type = armType(source.layout.shapes, to);
        frame.variants.push(to);
        const loaded = frame.add(new Syntax([frame.type.keyword + ".Read(", ")"], [value]));
        frame.type = previous;
        return loaded;
    }
    if (from.position === to.position || source.program.types.kind(from).same(kindNever)) {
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

export function coalesce(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    const left: borrow<Use> = node.left;
    const fallback: borrow<Use> = node.fallback;
    const acquire = node.acquire;
    if (left.mode.mutable() && fallback.mode.mutable()) {
        return coalescePlace(frame, source, node, result);
    }
    const first = writeUse(frame, source, left);
    const original = source.body.expression(left.expression).type;
    if (absence(source.program, original)) {
        discard(frame, first);
        const right = writeInto(frame, source, fallback, result);
        return finishValue(frame, source, node.installs.no, right, "");
    }
    if (!tagged(source.program, original)) {
        if (acquire !== null) {
            const resultValue = left.save === null ? frame.keep(first) : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultValue, "");
        }
        return finishValue(frame, source, node.installs.yes, first, "");
    }
    const outputType = frame.type;
    frame.type = frame.routine.expressionTypes[first];
    const held = left.save === null ? frame.keep(first) : first;
    frame.type = outputType;
    const condition = frame.add(new Syntax(["", ".Tag == 0U"], [held]));
    const empty = frame.routine.child();
    const present = frame.routine.child();
    frame.routine.enter(empty);
    const stopped = source.program.types.kind(source.body.expression(fallback.expression).type).same(kindNever);
    const borrowed = left.mode.read() && fallback.mode.read() && tagged(source.program, result);
    let right = stopped
        ? writeUse(frame, source, fallback)
        : borrowed
          ? writeUnionLoan(frame, source, fallback)
          : writeInto(frame, source, fallback, result);
    if (stopped) {
        finishNever(frame, right);
    } else {
        right = finishValue(frame, source, node.installs.no, right, "");
    }
    frame.routine.leave();
    frame.routine.enter(present);
    if (acquire !== null) {
        completeAt(frame, source, acquire);
    }
    if (stopped && outputType.keyword === "void") {
        const done = frame.add(new DefaultValue());
        const install = node.installs.yes;
        if (install !== null) {
            completeAt(frame, source, install);
        }
        frame.routine.leave();
        frame.emit(new If(condition, empty, null));
        frame.routine.appendPrefix(present);
        frame.performed = done;
        return done;
    }
    const extracted = borrowed
        ? unionRead(frame, source, left, held)
        : original.position === result.position
          ? deliverValue(frame, source, original, result, held)
          : tagged(source.program, result)
            ? deliverArms(frame, source, original, result, held)
            : armOf(frame, source, held, result);
    const live = finishValue(frame, source, node.installs.yes, extracted, "");
    frame.routine.leave();
    const liveType = frame.routine.expressionTypes[live];
    const descriptors =
        liveType.keyword === "global::Tsonic.Runtime.UnionLoan" &&
        (stopped || frame.routine.expressionTypes[right].keyword === liveType.keyword);
    const target = descriptors ? liveType : outputType;
    frame.type = target;
    if (stopped) {
        frame.emit(new If(condition, empty, null));
        frame.routine.appendPrefix(present);
        return live;
    }
    if (frame.routine.blocks[empty].nodes.len() === 0 && frame.routine.blocks[present].nodes.len() === 0) {
        return frame.add(new Conditional(condition, right, live));
    }
    const slot = frame.temporary(target, "choice");
    frame.emit(new Declare(slot, null, false));
    const output = frame.add(new Reference(slot));
    frame.routine.enter(empty);
    frame.emit(new Assign(output, right, "="));
    frame.routine.leave();
    frame.routine.enter(present);
    frame.emit(new Assign(output, live, "="));
    frame.routine.leave();
    frame.emit(new If(condition, empty, present));
    return output;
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
    if (absence(source.program, id)) {
        if (!is<Literal | Reference | DefaultValue>(original)) {
            discard(frame, value);
        }
        result = frame.add(new Syntax(["default(global::Tsonic.Runtime.UnionLoan)"], []));
    } else {
        const whole = tagged(source.program, id);
        const tag = armTag(source.program, id);
        if (is<Reference>(original) && !original.constant && !native.scalar && !native.indirect) {
            const slot: uint32 = original.slot;
            stableHome(frame, slot);
        }
        const item: borrow<Expression> = frame.routine.expressions[value];
        if (is<Reference>(item) && (item.constant || !frame.routine.variables[item.slot].backing.isEmpty())) {
            let descriptor = new Reference(item.slot);
            descriptor.constant = item.constant;
            if (whole) {
                descriptor.lend = true;
            } else {
                descriptor.arm = tag;
            }
            result = frame.add(move(descriptor));
        } else {
            const prefix = whole ? "From(" : `Of(${tag}U, `;
            const text = "global::Tsonic.Runtime.UnionLoan." + prefix + "global::Tsonic.Runtime.Loan.Snapshot(";
            result = frame.add(new Syntax([text, "))"], [value]));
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
        input = frame.add(new Syntax([frame.type.keyword + ".Read(", ")"], [value]));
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

function coalescePlace(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    const left: borrow<Use> = node.left;
    const fallback: borrow<Use> = node.fallback;
    const acquire = node.acquire;
    const first = writeUse(frame, source, left);
    const original = source.body.expression(left.expression).type;
    if (absence(source.program, original)) {
        discard(frame, first);
        const right = writeUse(frame, source, fallback);
        return finishValue(frame, source, node.installs.no, right, "ref ");
    }
    if (!tagged(source.program, original)) {
        if (acquire !== null) {
            const resultPlace = left.save === null ? frame.hold(first, "ref ") : first;
            completeAt(frame, source, acquire);
            return finishValue(frame, source, node.installs.yes, resultPlace, "ref ");
        }
        return finishValue(frame, source, node.installs.yes, first, "ref ");
    }
    const row: borrow<Expression> = frame.routine.expressions[first];
    const held = is<Reference>(row) ? first : frame.hold(first, "ref ");
    const condition = frame.add(new Syntax(["", ".Tag == 0U"], [held]));
    const outer = frame.type;
    const extracted = armOf(frame, source, held, result);
    frame.type = outer;
    const block = frame.routine.child();
    frame.routine.enter(block);
    let right = writeUse(frame, source, fallback);
    const stopped = source.program.types.kind(source.body.expression(fallback.expression).type).same(kindNever);
    if (stopped) {
        finishNever(frame, right);
    } else {
        right = finishValue(frame, source, node.installs.no, right, "ref ");
    }
    frame.routine.leave();
    const present = frame.routine.child();
    frame.routine.enter(present);
    if (acquire !== null) {
        completeAt(frame, source, acquire);
    }
    const payload = finishValue(frame, source, node.installs.yes, extracted, "ref ");
    frame.routine.leave();
    if (stopped) {
        frame.emit(new If(condition, block, null));
        frame.routine.appendPrefix(present);
        return payload;
    }
    const hasWork = frame.routine.blocks[present].nodes.len() !== 0;
    if (frame.routine.blocks[block].nodes.len() !== 0 || hasWork) {
        frame.emit(new If(condition, block, hasWork ? present : null));
    }
    let choice = new Conditional(condition, right, payload);
    choice.byRef = true;
    return frame.add(move(choice));
}

export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const operand = writeUse(frame, source, use);
    return unionRead(frame, source, use, operand);
}
