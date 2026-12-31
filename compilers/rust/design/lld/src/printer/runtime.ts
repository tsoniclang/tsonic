/** [lld]
 * Owns: Closed runtime operation expression.
 * Copy snapshots, use whole-chunk slice operations and gather in lane order. Zero extent needs no slice access.
 * Identify each operation at its own unsafe opening so the safety inventory counts the prefix copy and the single write independently.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { AtomicMethod, Expression, RuntimeOperation } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

import type { Writer } from "./writer.js";

type Write = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

/** [lld] Print the operation of the role. An unfilled list prints its zero value through the given function. */
export function runtimeExpression(out: mut<Writer>, tree: Tree, row: RuntimeOperation, write: Write): void {
    design();
}

export function atomicEnd(out: mut<Writer>, row: AtomicMethod): void {
    design();
}

export function addressStart(out: mut<Writer>, name: string): void {
    design();
}

/** [lld] Keep both nullable store conversions as complete audited expressions. Qualify the null constructor beside its paired pointer casts. */
export function addressEnd(out: mut<Writer>, name: string): void {
    design();
}
