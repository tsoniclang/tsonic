import { Error, type mut } from "@platform/core";
import { kindArray, kindList, kindSlice } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeViewarray, runtimeViewlist } from "../../runtime/catalog.js";
import { type Intrinsic, intrinsicLen, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { type ExpressionId, invoke1 } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { runtimeCall } from "./apply.js";

export function plainInvoke(link: mut<Link>, name: Intrinsic, value: ExpressionId): ExpressionId {
    const callee = link.tree.expressions.add(name);
    return invoke1(link.tree, callee, value);
}

// UInt32(len(xs))
export function counted(link: mut<Link>, value: ExpressionId): ExpressionId {
    const length = plainInvoke(link, intrinsicLen, value);
    return plainInvoke(link, intrinsicUInt32, length);
}

// All elements as a slice, with the access that the place has.
export function viewed(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const kind = link.program.types.kind(type);
    if (kind.same(kindSlice)) {
        return value;
    }
    if (kind.same(kindArray)) {
        return runtimeCall(link, runtimeViewarray, value);
    }
    if (!kind.same(kindList)) {
        throw new Error("Expected an array, a list or a slice");
    }
    return runtimeCall(link, runtimeViewlist, value);
}
