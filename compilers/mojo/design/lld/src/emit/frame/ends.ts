/** [lld]
 * Owns: Whether native control can reach the end of a written block.
 * Excludes: Deciding reachability of the source program, which the event graph supplies.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import type { Statement } from "../../tree/statement.js";
import type { Link } from "./link.js";

/** [lld] Whether every `break` out of the loop around this block has an assignment to the signal directly before it. The signal then needs no value before the loop. */
export function signals(link: Link, block: Block, signal: Id<Binding>): boolean {
    design();
}

/** [lld] Whether native control reaches the place behind this block. An empty block passes. */
export function passes(link: Link, block: Block): boolean {
    design();
}

/** [lld] Whether native control passes this statement: not after a raise, a return, a jump, a call that never returns, a choice whose arms all leave, or a `while True` without a break. */
export function passed(link: Link, row: Statement): boolean {
    design();
}
