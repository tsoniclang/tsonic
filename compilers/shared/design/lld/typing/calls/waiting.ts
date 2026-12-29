/** [lld]
 * Owns: When a written number, an array literal or an arrow waits for its siblings
 * Excludes: Its type
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { PartialCall } from "../inputs/callee.js";
import { type Invocation } from "./calls.js";
import { ArrowSite } from "../closures/captures.js";
import type { Context } from "../context/context.js";
import { type WrittenNumber } from "../values/literals.js";
import type { Overloads } from "../inference/overloads.js";

export type Waiting = WrittenNumber | ArrowSite | ArraySite;

export class ArraySite implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId) {
        design();
    }
}

export function waitingArrow(context: Context, node: NodeId): ArrowSite | null {
    design();
}

export function waiting(
    context: Context,
    target: PartialCall | Overloads,
    invocation: Invocation,
    position: uint32,
): Waiting | null {
    design();
}
