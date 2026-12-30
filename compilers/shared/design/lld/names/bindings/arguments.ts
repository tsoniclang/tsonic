/** [lld]
 * Data and work: The bounds and the default of a type parameter, how many arguments a use writes, and how many it
 *   needs
 * A labelled or unlabelled constructor entry has one domain. Exclude its label from bounds.
 * A result promise after the list changes neither entry count nor order.
 * Excludes: forming a type
 */

import { design } from "../../design.js";
import { type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";

// Iterate declared parameters and nested entries in source order. Start at
// the parameter list and resume one node after the binder just returned.
export function nextBinder(syntax: Syntax, list: NodeId, start: uint32): NodeId | null {
    design();
}

export function boundCount(syntax: Syntax, binder: NodeId): uint32 {
    design();
}

export function boundAt(syntax: Syntax, binder: NodeId, slot: uint32): NodeId {
    design();
}

export function entriesOf(syntax: Syntax, binder: NodeId): NodeId | null {
    design();
}

export function defaultOf(syntax: Syntax, binder: NodeId): NodeId | null {
    design();
}

export function requiredOf(syntax: Syntax, list: NodeId): uint32 {
    design();
}

export function requiredCount(syntax: Syntax, declaration: NodeId): uint32 {
    design();
}

// [lld] The first explicit input in either a type application or a call's argument list.
export function argumentStart(syntax: Syntax, list: NodeId): uint32 {
    design();
}

export function writtenCount(syntax: Syntax, use: NodeId): uint32 {
    design();
}
