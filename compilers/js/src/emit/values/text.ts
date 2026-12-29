import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Join } from "@core/operations/build";
import { type Constant, ScalarConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import { domainFloat16, domainBFloat16, domainFloat32 } from "@names/declarations/standard";
import { floating } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { is, type mut, type uint32 } from "@platform/core";
import { formString, NumberShape, wide } from "../../layout/model/shape.js";
import {
    type RuntimeFunction,
    runtimeShowHalf,
    runtimeShowBFloat,
    runtimeShowDouble,
    runtimeShowSingle,
} from "../../runtime/catalog.js";
import { assign } from "../slots/result.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { operatorAdd, operatorGreater } from "../../tree/operator.js";
import { binary, type ExpressionId, integer, invokeMember, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { incoming } from "./place.js";
import { type Source } from "../frame/source.js";

// The char is the code point itself. Advance before a continue can leave the round.
export function character(frame: mut<Frame>, source: ExpressionId, index: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(index);
    const read = invokeMember(frame.link.tree, source, "codePointAt", inputs);
    const code = frame.keep(read, "code");
    const limit = integer(frame.link.tree, 65535);
    const wide = binary(frame.link.tree, operatorGreater, code, limit);
    const two = integer(frame.link.tree, 2);
    const one = integer(frame.link.tree, 1);
    const width = frame.link.tree.expressions.add(new Choice(wide, two, one));
    const next = binary(frame.link.tree, operatorAdd, index, width);
    assign(frame, index, next);
    return code;
}

// The type of a part, or null for a text that is a constant.
function partType(source: Source, value: Taken): TypeId | null {
    if (!is<Id<Constant>>(value)) {
        return source.slot(value).type;
    }
    const constant = source.program.value(value);
    return is<ScalarConstant>(constant) ? constant.type : null;
}

// The runtime function that writes a part, or null if `+` writes it as the language does.
function shown(source: Source, type: TypeId | null): RuntimeFunction | null {
    const shape = type === null ? null : source.layout.shapes.at(type);
    if (!is<NumberShape>(shape) || !floating(shape.domain)) {
        return null;
    }
    if (shape.domain.same(domainFloat16)) {
        return runtimeShowHalf;
    }
    if (shape.domain.same(domainBFloat16)) {
        return runtimeShowBFloat;
    }
    return shape.domain.same(domainFloat32) ? runtimeShowSingle : runtimeShowDouble;
}

// a + b + c. It begins with a text, because `+` would add two numbers.
export function joined(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    let parts = new IdList<Expression>();
    let texts = false;
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const value = source.code.body.taken(source.code.body.at(operation.parts, position));
        const type = partType(source, value);
        const show = shown(source, type);
        const given = incoming(frame, source, value, false).value;
        parts.append(show === null ? given : frame.link.invoke1(show, given));
        if (position < 2 && (type === null || show !== null || source.layout.shapes.form(type).same(formString))) {
            texts = true;
        }
    }
    let result = texts ? parts.at(0) : text(frame.link.tree, "");
    for (let position: uint32 = texts ? 1 : 0; position < parts.count(); position += 1) {
        result = binary(frame.link.tree, operatorAdd, result, parts.at(position));
    }
    return result;
}
