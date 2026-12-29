/** [lld]
 * Owns: The six actions of a `Word`, with element and orders as static arguments
 * Excludes: The pairs that are permitted
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type Primitive } from "../../names/declarations/standard.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import { ResourceUse } from "./resources.js";

export function wordInit(
    context: mut<Context>,
    site: NodeId,
    element: TypeId,
    reports: mut<Reports>,
): ResourceUse | null {
    design();
}

export function wordCall(
    context: mut<Context>,
    list: NodeId,
    head: NodeId,
    primitive: Primitive,
    reports: mut<Reports>,
): ResourceUse | null {
    design();
}
