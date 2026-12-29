/** [lld]
 * Owns: Typed child edges and phases as each occurrence is lowered through the body builder
 * Excludes: Looking up a syntax site, inspecting completed proof blocks or selecting an ownership fact
 */

import { design } from "../../design.js";
import type { Builder } from "../../core/bodies/builder.js";
import type { ExpressionKind } from "../../core/bodies/expressions.js";
import type { Child, OpenScalar, Pause } from "../../core/bodies/links.js";
import type { StatementKind } from "../../core/bodies/statements.js";
import type { ExpressionRef, Point, StatementRef } from "../../core/bodies/structure.js";
import type { Target } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import type { mut, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

/** [lld]
 * One stack per builder. Each open construct owns its immediate child results.
 * An expression result survives a void proof value. A statement result survives
 * an empty block. A nested evaluation cannot consume a sibling of its parent.
 * The producer installs each child in its named field or ordered list once.
 * Discard the stack with a refused build. Never retain the typing arenas.
 */
export class Occurrences {
    /** [lld] Start outside the root with no pending children. */
    constructor() {
        design();
    }

    /** [lld] Open the next statement before any child or proof work, including an implicit sequence. */
    statement(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin): StatementRef {
        design();
    }

    /** [lld] Return the active declaration owner even while its initializer is being evaluated. */
    enclosing(): StatementRef {
        design();
    }

    /** [lld] Open a new expression on every visit, including implicit calls and repeated projections. */
    expression(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, type: TypeId): ExpressionRef {
        design();
    }

    /** [lld] Take the next completed expression for this parent's next operand in evaluation order. */
    child(this: mut<Occurrences>): Child {
        design();
    }

    /** [lld] Move exactly the requested ordered group, allowing empty inputs, captures or parts. */
    children(this: mut<Occurrences>, count: uint32): List<Child> {
        design();
    }

    /** [lld] Take one completed statement for a named child, such as the positive arm or loop body. */
    branch(this: mut<Occurrences>): StatementRef {
        design();
    }

    /** [lld] Transfer all remaining direct statements in the source order of this sequence. */
    sequence(this: mut<Occurrences>): List<StatementRef> {
        design();
    }

    /** [lld]
     * Require all direct children to have been consumed. Close the expression
     * through Builder and append its use to the parent. The take point names
     * the actual observation, selection or delivery. A tested child also
     * carries its reserved decision. No other child has a decision.
     * Retain a saved value by
     * a new binding and distinct reads whenever it is subsequently used twice.
     */
    endExpression(
        this: mut<Occurrences>,
        builder: mut<Builder>,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar>,
        mode: PassingMode,
        take: Point,
        decision: Point | null,
    ): void {
        design();
    }

    /** [lld] Close a complete statement. Attach it once to its parent or close the root. */
    endStatement(this: mut<Occurrences>, builder: mut<Builder>, kind: owned<StatementKind<Child, Pause, Point>>): void {
        design();
    }
}

/** [lld] Allocate the distinct pending, resumed and close points of one wait, request or offer. */
export function pause(builder: mut<Builder>): Pause {
    design();
}
