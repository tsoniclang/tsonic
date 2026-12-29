/** [lld]
 * Owns: the names that a declaration or a pattern makes
 * Excludes: from where each can be used
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { Child } from "../../syntax/nodes/children.js";
import type { Production } from "../../syntax/nodes/production.js";
import type { NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";

export function hasParts(syntax: Syntax, name: NodeId): boolean {
    design();
}

export function partNames(syntax: Syntax, root: NodeId, names: mut<NodeList>): void {
    design();
}

export function localName(data: Production): Child | null {
    design();
}

export function declaredNames(syntax: Syntax, item: NodeId, names: mut<NodeList>): void {
    design();
}

export function evaluated(syntax: Syntax, constant: NodeId, data: ModuleConstant, position: uint32): boolean {
    design();
}

export function evaluation(syntax: Syntax, constant: NodeId, data: ModuleConstant): NodeId {
    design();
}
