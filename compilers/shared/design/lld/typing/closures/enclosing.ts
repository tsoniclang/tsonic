import { design } from "../../design.js";
import type { IdList } from "../../base/identity/list.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ParameterList } from "../../types/rows/type-rows.js";
import { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Local } from "../rows/locals.js";
export function openArrow(
    context: Context,
    outer: TypedRows,
    node: NodeId,
    inputs: ParameterList,
    readers: mut<IdList<Local>>,
): TypedRows {
    design();
}
export function outerPath(context: mut<Context>, rows: TypedRows, arrow: NodeId): uint32 | null {
    design();
}
