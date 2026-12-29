import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Production } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
export function namesFields(data: Production): boolean {
    design();
}
export function distinctFields(syntax: Syntax, site: NodeId, reports: mut<Reports>): boolean {
    design();
}
