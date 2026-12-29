/** [lld]
 * Owns: Which named children and binding declarations survive the decisions of active, before assigning new ids
 * Excludes: Answering a test, traversing syntax, proving a path or closing a type
 *
 * Read each old Link once with Kept. Bind each choice directly to its tested Child.decision on the evaluating
 * child. Distinguish each key and guard by its point, even with a shared subject. Walk the named
 * children from the root with a work list. Loop references, declaration backlinks and use points are references,
 * never extra visits. Retain the root sequence, required empty blocks and operands with no operations. Skip a
 * discarded subtree before collecting any of its constants, types, closures or layout requirements.
 *
 * Width zero can mean an unvisited arm, a removed answer, a silenced handler, or an erased proof transfer.
 * Only a recorded decision selects an arm. A removed transfer cannot erase its producer's effects. Compute the
 * live prefix of each evaluated list, including failed prefixes, from the linked sites and the selected edges.
 * Take direct operands from core/bodies/children. Use the same child order during selection and verification.
 * Only an alternative with a recorded choice needs a narrower walk. A statement with unvisited proof work
 * still survives when one of its children ran before failure. A wholly unvisited suffix cannot add a demand.
 * No dependence on the order in which a lowering visitor allocated its child rows.
 */

import { design } from "../design.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { Structure } from "../core/bodies/links.js";
import type {
    BodyStamp,
    BindingRef,
    ExpressionRef,
    Occurrence,
    Point,
    ScopeRef,
    StatementRef,
} from "../core/bodies/structure.js";
import type { Kept } from "./kept.js";

/** [lld] Check the stamp and bounds before indexing a statement, expression, local or scope in either pass. */
export function checked(owner: BodyStamp, id: Occurrence | BindingRef | ScopeRef, count: uint32): uint32 {
    design();
}

/**
 * [lld] Private to one trimming pass. Own only marks and selected edges. Reuse the same marks for storage and
 * structure, then discard them. Check the source stamp and the bounds of each family before indexing.
 */
export class Retained {
    /** [lld] Associate the final decisions with their typed children, including a selected empty alternative. */
    constructor(source: Structure, kept: Kept) {
        design();
    }

    /** [lld] Whether this row survives. A folded wrapper may disappear while its selected contents remain. */
    statement(id: StatementRef): boolean {
        design();
    }

    /** [lld] Include all required operands, including a retained literal with no operation of its own. */
    expression(id: ExpressionRef): boolean {
        design();
    }

    /**
     * [lld] Include parameters, captures, declarations and protocol locals. A proof-only temporary follows its
     * slot's use mark, never the enclosing block alone. Retain a named local only when its use or declaration
     * survives. The new local and slot domains must remain in bijection.
     */
    binding(id: BindingRef): boolean {
        design();
    }

    /** [lld] Include each surviving sequence's scope and the parent chain of each surviving binding. */
    scope(id: ScopeRef): boolean {
        design();
    }

    /** [lld] Lookup by the exact decision point. Null leaves the dynamic choice in the structure. */
    choice(test: Point): boolean | null {
        design();
    }

    /** [lld] Drop a silenced handler independently of a surviving finally. Unwrap only when Kept did so. */
    handler(id: StatementRef): boolean {
        design();
    }

    /** [lld] Follow a folded wrapper to its surviving child. Never coalesce distinct uses by Origin. */
    forward(id: Occurrence): Occurrence {
        design();
    }

    /** [lld] Join the typed uses with the proof slot and scope marks once, before numbering either column. */
    storage(this: mut<Retained>, source: Structure, slots: mut<Uint32Vector>, scopes: mut<Uint32Vector>): void {
        design();
    }

    /** [lld] True when all occurrences and phase lists can stay in this body without compaction. */
    complete(): boolean {
        design();
    }
}
