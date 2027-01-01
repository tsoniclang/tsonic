import type { Block } from "../tree/block.js";
import type { Binding } from "../tree/binding.js";
import type { Run } from "../tree/run.js";
import type { Branch, CheckedPayload } from "../tree/statement.js";
/** [lld]
 * A primitive compound assignment fixes the integer literal type from its left place. Use the existing bounded integer spelling.
 * Discard the supplied value at its installation if no separate field will hold it. Keep all evaluation effects.
 * Owns: Binding patterns for records and sequences.
 * Render the pattern and scrutinee of a selected payload without repeating the original test.
 * Share the spelling of checked patterns with conditions in expressions.
 * Print both blocks with their respective selected bindings using one scrutinee.
 * Only a propagating call returning unit may replace an adjacent empty success. Preserve non-unit discards and comment boundaries.
 * Read a mutable projection through the bound name of its own arm.
 * Use the same reference spelling for borrowed payload patterns in statements as in choices.
 * On a guard with two payloads, export the continuing binding from a single exhaustive match. The first payload belongs to the departing block.
 * Only typed Presence and Matches supply a tested pattern.
 * Only a selected failing unit call can use the compact attempt form.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Attempt } from "../tree/statement.js";
import type { Id } from "@base/identity/id";
import { type Expression } from "../tree/expression.js";
import { type mut, type uint32 } from "@platform/core";
import type { Assign, Evaluate, Decompose, Grow, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Storage, Destroy, Initialize, type Installed, type Hold } from "../tree/statement.js";
import type { Writer } from "./writer.js";

export function decompose(out: mut<Writer>, tree: Tree, row: Decompose): void {
    design();
}

export function setFlag(out: mut<Writer>, tree: Tree, row: Assign): void {
    design();
}

export function hold(out: mut<Writer>, tree: Tree, row: Hold): void {
    design();
}

export function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | Initialize): void {
    design();
}

export function install(out: mut<Writer>, tree: Tree, row: Installed): void {
    design();
}

export function store(out: mut<Writer>, tree: Tree, row: Store): void {
    design();
}

export function grow(out: mut<Writer>, tree: Tree, row: Grow): void {
    design();
}

/** [lld] Preserve effects at the selected point. Print a call as a statement, a required use as a wildcard, and a context-dependent discarded value with its source type. Keep a moving discard of a place scoped. */
export function tailUnit(out: mut<Writer>, tree: Tree, body: Block, position: uint32): boolean {
    design();
}

export function evaluate(out: mut<Writer>, tree: Tree, row: Evaluate): void {
    design();
}

/** [lld] Use a pattern for payload tags. Keep an absence test in the ordinary expression grammar when no binding is introduced. */
export function testedPattern(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    design();
}

export function collecting(out: mut<Writer>, tree: Tree, row: Attempt): void {
    design();
}

/** [lld] Print the binding and its single subject either as a guard or a conditional. */
export function payloadPair(
    out: mut<Writer>,
    tree: Tree,
    row: Branch,
    first: CheckedPayload,
    second: CheckedPayload,
): void {
    design();
}

export function payloadPattern(out: mut<Writer>, tree: Tree, row: CheckedPayload, guard: boolean): void {
    design();
}

/** [lld] Print a simultaneous test of several present locals. */
export function presentPattern(out: mut<Writer>, tree: Tree, names: Run<Binding>): void {
    design();
}
