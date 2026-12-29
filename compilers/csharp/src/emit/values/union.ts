import { kindNever } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { armType } from "../../layout/shape.js";
import { absence } from "../../layout/union.js";
import { writeUse, writeInto } from "../expressions/expression.js";
import { discard } from "../statements/statement.js";
import { Declare, Assign, If } from "../../tree/statement.js";
import { Syntax, Reference, type Expression, Literal, TextLiteral } from "../../tree/expression.js";
import type { TypeId } from "@types/rows/type-rows";
import { rowAt, rowCount } from "@platform/list";
import { armTag, tagged } from "../../layout/union.js";
import { Aggregate, ArmTest, Child, DefaultValue, Widening } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, TypeTest } from "@core/bodies/expressions";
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
    return deliverValue(frame, source, original, target, value);
}

export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    if (from.position === to.position || source.program.types.kind(from).same(kindNever)) {
        return value;
    }
    const outer = frame.type;
    const type = armType(source.layout.shapes, to);
    if (!tagged(source.program, to)) {
        if (!tagged(source.program, from)) {
            return value;
        }
        frame.type = type;
        const read = frame.routine.expressionTypes[value].keyword === "global::Tsonic.Runtime.UnionLoan";
        const suffix = read ? `.Read<${type.keyword}>()` : `.Data.a${armTag(source.program, to)}`;
        const projected = frame.add(new Syntax(["", suffix], [value]));
        frame.type = outer;
        return projected;
    }
    frame.type = type;
    let result: uint32;
    if (tagged(source.program, from)) {
        let arms = new Widening(new Child(value), type);
        for (let i: uint32 = 0; i < source.program.types.memberCount(from); i += 1) {
            const arm = source.program.types.member(from, i);
            for (let j: uint32 = 0; j < source.program.types.memberCount(to); j += 1) {
                if (source.program.types.member(to, j).position === arm.position) {
                    arms.tags.push(armTag(source.program, arm));
                }
            }
        }
        result = frame.add(move(arms));
    } else {
        if (absence(source.program, from)) {
            const item: borrow<Expression> = frame.routine.expressions[value];
            if (!is<Literal | Reference | DefaultValue>(item)) {
                discard(frame, value);
            }
        }
        let aggregate = new Aggregate(type);
        aggregate.armIndex = armTag(source.program, from);
        aggregate.items.push(new Child(value));
        result = frame.add(move(aggregate));
    }
    frame.type = outer;
    return result;
}

export function coalesce(frame: mut<Frame>, source: Source, left: Use, fallback: Use, result: TypeId): uint32 {
    const first = writeUse(frame, source, left);
    const original = source.body.expression(left.expression).type;
    if (absence(source.program, original)) {
        discard(frame, first);
        return writeInto(frame, source, fallback, result);
    }
    if (!tagged(source.program, original)) {
        return deliverValue(frame, source, original, result, first);
    }
    const held = left.save === null ? frame.keep(first) : first;
    const condition = frame.add(new Syntax(["", ".Tag == 0U"], [held]));
    const empty = frame.routine.child();
    const present = frame.routine.child();
    const target = frame.type;
    const slot = frame.temporary(target, "choice");
    frame.emit(new Declare(slot, null, false));
    const output = frame.add(new Reference(slot));
    frame.routine.enter(empty);
    const right = writeInto(frame, source, fallback, result);
    frame.emit(new Assign(output, right, "="));
    frame.routine.leave();
    frame.routine.enter(present);
    const payload = optionalPayload(source.program, original);
    let live: uint32;
    if (payload !== null) {
        const type = armType(source.layout.shapes, payload);
        const borrowed = frame.routine.expressionTypes[held].keyword === "global::Tsonic.Runtime.UnionLoan";
        const path = borrowed ? `.Read<${type.keyword}>()` : `.Data.a${armTag(source.program, payload)}`;
        const inner = frame.add(new Syntax(["", path], [held]));
        live = deliverValue(frame, source, payload, result, inner);
    } else {
        live = deliverValue(frame, source, original, result, held);
    }
    frame.emit(new Assign(output, live, "="));
    frame.routine.leave();
    frame.emit(new If(condition, empty, present));
    return output;
}
