import { type Adjustment } from "../tree/choices.js";
/** [lld]
 * Owns: Closed runtime operation expression.
 * Copy snapshots, use whole-chunk slice operations and gather in lane order. Zero extent needs no slice access.
 * Identify each operation at its own unsafe opening so the safety inventory counts the prefix copy and the single write independently.
 * Print the prefix and suffix of each typed conversion around its one operand.
 * Keep selection of an adaptation in the adapter or emitter.
 * Map each present borrowed string to its slice. Do not lend the temporary Option.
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

export function adjustmentStart(out: mut<Writer>, name: Adjustment): void {
    design();
}

/** [lld] Keep both nullable store conversions as complete audited expressions. Qualify the null constructor beside its paired pointer casts. */
export function adjustmentEnd(out: mut<Writer>, name: Adjustment): void {
    design();
}
