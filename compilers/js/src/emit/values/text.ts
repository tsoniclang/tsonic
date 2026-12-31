import { type List, rowAt, rowCount } from "@platform/list";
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
import type { Stored } from "../frame/address.js";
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
    if (source.program.types.storageKind(type).same(kindChar)) {
        return intrinsic1(frame.link.tree, intrinsicFromCodePoint, value);
    }
    const show = shown(source, type);
    return show === null ? value : frame.link.invoke1(show, value);
}

export function joined(frame: mut<Frame>, parts: List<Stored>, startsAsText: boolean): ExpressionId {
    const direct = startsAsText && rowCount(parts) !== 0;
    let result = direct ? rowAt(parts, 0).value : text(frame.link.tree, "");
    for (let i: uint32 = direct ? 1 : 0; i < rowCount(parts); i += 1) {
        result = binary(frame.link.tree, operatorAdd, result, rowAt(parts, i).value);
    }
    return result;
}
