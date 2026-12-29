import { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import type { mut } from "@platform/core";
import { runtimeBounds, runtimeRemoveByte } from "../../runtime/catalog.js";
import { Element, type Expression } from "../../tree/expression.js";
import { operatorGreaterEqual } from "../../tree/operator.js";
import { binary, type ExpressionId, integer, member, invokeMember } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { faultSite, type Source } from "../frame/source.js";

// Fails outside of the list. Then: list.splice(index, 1)[0]
export function remove(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    packed: boolean,
    inputs: IdList<Expression>,
    used: boolean,
): ExpressionId {
    const list = inputs.at(0);
    const index = inputs.at(1);
    const count = member(frame.link.tree, list, packed ? "count" : "length");
    const outside = binary(frame.link.tree, operatorGreaterEqual, index, count);
    frame.fault(outside, runtimeBounds, faultSite(source, id, "Remove"));
    if (packed) {
        return frame.link.invoke(runtimeRemoveByte, inputs);
    }
    let part = new IdList<Expression>();
    part.append(index);
    part.append(integer(frame.link.tree, 1));
    const removed = invokeMember(frame.link.tree, list, "splice", part);
    if (!used) {
        return removed;
    }
    const zero = integer(frame.link.tree, 0);
    return frame.link.tree.expressions.add(new Element(removed, zero));
}
