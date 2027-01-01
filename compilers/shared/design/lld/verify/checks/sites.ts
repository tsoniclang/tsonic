/** [lld]
 * Owns: structural references, scope and binding identity and statement parentage.
 * Check the sealed owner and the reverse introduction of every declared binding. Include anonymous
 * declarations, patterns, splits, traversal, catches and a finalizer's pending error. No other temporary
 * acquires an introduction. Validate identity and multiplicity after relocation.
 * Excludes: execution order within proof blocks and matching operations to transfers.
 */
import { design } from "../../design.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Child, Pause, Structure } from "../../core/bodies/links.js";
import type { BindingRef, Occurrence, Phase, Point, StatementRef } from "../../core/bodies/structure.js";
import type { Verified } from "../../core/bodies/verified.js";

/** [lld] Require this owner and a binding within the current table. */
export function binding(tree: Structure, id: BindingRef): boolean {
    design();
}

/** [lld] Look up the phase only after checking its owner, family and bounds. */
export function phase(tree: Structure, point: Point): Phase | null {
    design();
}

/** [lld] Require the named occurrence and an existing phase. */
export function owns(tree: Structure, id: Occurrence, point: Point): boolean {
    design();
}

/** [lld] Match suspend, resume and close on the same occurrence. */
export function pause(tree: Structure, id: Occurrence, value: Pause): boolean {
    design();
}

/** [lld] Require a Test on the child expression. */
export function decision(tree: Structure, input: Child): boolean {
    design();
}

/** [lld] Check the rooted scope tree and the exact correspondence to proof scopes and slots. */
export function storage(code: Verified): boolean {
    design();
}

/** [lld] Record parent and sibling position only for structural children. */
export class Statements {
    constructor(tree: Structure) {
        design();
    }

    /** [lld]
     * Visit every statement once from the root sequence. Check each
     * destination, declaration, loop reference and leave before use.
     * Jump targets and shared switch destinations do not add parents.
     */
    valid(this: mut<Statements>, tree: Structure): boolean {
        design();
    }

    /** [lld] The enclosing statement of a checked non-root child. */
    parent(id: StatementRef): StatementRef {
        design();
    }

    /** [lld] The child's position within that parent. */
    order(id: StatementRef): uint32 {
        design();
    }
}
