/** [lld]
 * Use a multiline match group with one arm per line, including the fallback.
 * Measure alternatives of matches! as a single sequence, breaking before each bar when the resolved names make the pattern too wide.
 * A constant test still evaluates its operand. Group its block in an operator.
 * Owns: Scope of a borrowed place and the patterns that reach below an arm of a union.
 * Print a place from the outermost tag down to the borrowed field. Hold a group of selected sibling fields in the same match.
 * Pass paths separately to the import plan, including fields of assembled values. Preserve ref and ref mut in shorthand.
 * Measure alternatives and arm lists in the module. A struct rest pattern has no trailing comma.
 * A whole unboxed optional payload of a named place takes its checked shared or mutable reference directly. Keep patterns for sibling fields, nested arms, boxes and temporaries.
 * Use None as the fallback only for an outer option whose inner pattern is irrefutable.
 * Bind the innermost selected field by shorthand and use the arm word for a whole value.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut, type owned, type uint32 } from "@platform/core";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Run } from "../tree/run.js";
import type { Writer } from "./writer.js";
import { type Expression, type Part, type Matches, type Extract } from "../tree/expression.js";
import type { Id } from "@base/identity/id";
import type { HeldPart } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";

/** [lld] A test of the sole absence tag tests its owner once using the native option predicate. Negation selects the complementary predicate. */
export function absentSubject(tree: Tree, test: Expression): Id<Expression> | null {
    design();
}

type Print = (out: mut<Writer>, tree: Tree, id: Id<Expression>) => void;

/** [lld] Prints a place below an arm of a union as one match whose pattern ends at that place. The outer printer supplies the
 * recursive expression. Used by printer/code for arms, for their fields and for the address of either. */
export class ArmPrinter {
    constructor(expression: owned<Print>) {
        design();
    }

    /** [lld] Print the selected tag test or payload with the same arm patterns used for places and borrows. */
    selection(out: mut<Writer>, tree: Tree, id: Id<Expression>, row: Matches | Extract): void {
        design();
    }

    /** [lld] Print the place, or a loan of it. Returns false and prints nothing where the place is not below an arm that a
     * pattern can reach. The caller then prints the row by its own form. */
    reach(out: mut<Writer>, tree: Tree, id: Id<Expression>, loan: boolean | null): boolean {
        design();
    }

    /** [lld] Whether reach would print this place. Asked before a postfix, which needs parentheses around it. */
    reaches(tree: Tree, id: Id<Expression>): boolean {
        design();
    }

    /** [lld] Print the let statement of a held arm: one match whose pattern lends each part under its own name. */
    held(out: mut<Writer>, tree: Tree, parts: Run<HeldPart>): void {
        design();
    }

    /** [lld] Print an arm or a common field as a place. A block and a union of loans have a form without a deeper pattern. */
    place(out: mut<Writer>, tree: Tree, id: Id<Expression>): void {
        design();
    }
}

export function groupElements(out: mut<Writer>, tree: Tree, run: Run<Expression>): Uint32Vector | null {
    design();
}

export function groupedElement(
    out: mut<Writer>,
    tree: Tree,
    run: Run<Expression>,
    groups: Uint32Vector,
    i: uint32,
): void {
    design();
}

/** [lld] The value of a storage slot which is filled here. The slot itself is not lent. */
export function presentSlot(out: mut<Writer>, name: string, write: boolean): void {
    design();
}

/** [lld] A field of a value that only some ways have assembled, without the outer parentheses. An argument has its own. */
export function assembledPart(out: mut<Writer>, tree: Tree, row: Part): void {
    design();
}
