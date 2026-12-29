import type { IdList } from "@base/identity/list";
import { domainFloat16, domainBFloat16, domainFloat32 } from "@names/declarations/standard";
import { floating, kindChar } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { is, type mut, type uint32 } from "@platform/core";
import { NumberShape } from "../../layout/model/shape.js";
import {
    type RuntimeFunction,
    runtimeShowHalf,
    runtimeShowBFloat,
    runtimeShowDouble,
    runtimeShowSingle,
} from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicFromCodePoint } from "../../tree/intrinsic.js";
import { operatorAdd } from "../../tree/operator.js";
import { binary, type ExpressionId, intrinsic1, text } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Source } from "../frame/source.js";

// Only floating formats need a runtime formatter.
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

export function formatted(frame: mut<Frame>, source: Source, type: TypeId, value: ExpressionId): ExpressionId {
    if (source.program.types.kind(type).same(kindChar)) {
        return intrinsic1(frame.link.tree, intrinsicFromCodePoint, value);
    }
    const show = shown(source, type);
    return show === null ? value : frame.link.invoke1(show, value);
}

export function joined(frame: mut<Frame>, parts: IdList<Expression>): ExpressionId {
    let result = text(frame.link.tree, "");
    for (let i: uint32 = 0; i < parts.count(); i += 1) {
        result = binary(frame.link.tree, operatorAdd, result, parts.at(i));
    }
    return result;
}
