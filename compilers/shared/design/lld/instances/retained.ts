/** [lld]
 * Keep both binding identities and the exact acquisition of a checked
 * pattern delivery together with the check across selection.
 * Owns: Which named children and binding declarations survive the decisions of active, before assigning new ids
 * Excludes: Answering a test, traversing syntax, proving a path or closing a type
 *
 * Read each old Link once with Kept. Bind each choice directly to its tested Child.decision on the evaluating
 * child. A conditional Store owns its own decision on the statement. Visit the selected place unconditionally
 * and its replacement only on a possible write. Distinguish each key and guard by its point, even with a shared subject. Walk the named
 * children from the root with a work list. Loop references, declaration backlinks and use points are references,
 * never extra visits. Retain the root sequence, required empty blocks and operands with no operations. Skip a
 * discarded subtree before collecting any of its constants, types, closures or layout requirements.
 *
 * Width zero can mean an unvisited arm, a removed answer, a silenced handler, or an erased proof transfer.
 * When substitution erases the background transfer at the exact handoff of a Start, forward that
 * wrapper to its operand. Visit the operand once if its parent survives. An unvisited handoff alone
 * does not establish this replacement. No consumer needs to classify the result type again.
 * A proven present coalescence retains its left operand once and drops the fallback. Forward to
 * that operand only for equal types. Otherwise keep the extraction and its phases on the result row.
 * Only a recorded decision selects an arm. A removed transfer cannot erase its producer's effects. Compute the
 * live prefix of each evaluated list, including failed prefixes, from the linked sites and the selected edges.
 * Take direct operands from core/bodies/children. Use the same child order during selection and verification.
 * Only an alternative with a recorded choice needs a narrower walk. A statement with unvisited proof work
 * still survives when one of its children ran before failure. A wholly unvisited suffix cannot add a demand.
 * A folded branch retains an evaluation when either the predicate or the enclosing statement has
 * surviving work, including the predicate scope even on an absent arm. Keep the loop predicate at
 * its iteration point. An initially false test excludes both the body scope and step. A post-test
 * cannot exclude its preceding body. Apply the same reachability rule to
 * the optional step as to a sequence member. Omit the step if all its
 * linked work is unvisited, including when the body always leaves the loop.
 * A continue reaching the step still keeps it and its children.
 * Keep the saved count and skipped storage of a live pattern.
 * No dependence on the order in which a lowering visitor allocated its child rows.
 */

import { design } from "../design.js";
import type { borrow, mut, owned, uint32 } from "../platform/core.js";
import type { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { List } from "../platform/list.js";
import type { Body } from "../core/bodies/body.js";
import type { Child, Structure } from "../core/bodies/links.js";
import type {
    BodyStamp,
    BindingRef,
    ExpressionRef,
    Occurrence,
    Point,
    ScopeRef,
    StatementRef,
} from "../core/bodies/structure.js";
import type { ConstantId } from "../core/storage/constant.js";
import type { Kept } from "./kept.js";

/** [lld] Check the stamp and bounds before indexing a statement, expression, local or scope in either pass. */
export function checked(owner: BodyStamp, id: Occurrence | BindingRef | ScopeRef, count: uint32): uint32 {
    design();
}

/** [lld] One reached group of labels. A null destination requires a fresh impossible empty sequence. */
export class Labels {
    /** [lld] Reached tests in evaluation order. An empty list denotes the final default. */
    readonly keys: List<Child>;
    /** [lld] Test reached only after a key matches. Null when the match suffices. */
    readonly guard: Child | null;
    /** [lld] Original live destination. Null when only the label effects remain. */
    readonly body: StatementRef | null;

    /** [lld] One equality constant for each retained key, in order. Null for default or a computed test. */
    readonly constants: List<ConstantId> | null;

    constructor(
        keys: owned<List<Child>>,
        guard: Child | null,
        body: StatementRef | null,
        constants: owned<List<ConstantId> | null>,
    ) {
        design();
    }
}

/** [lld] Retained arms and the one shared miss, computed once from the original decision points. */
export class Cases {
    /** [lld] Surviving label groups, including effectful failures, in source order. */
    readonly arms: List<Labels>;
    /** [lld] Destination after all tests fail, shared with the default when present. */
    readonly miss: StatementRef | null;

    constructor(arms: owned<List<Labels>>, miss: StatementRef | null) {
        design();
    }
}

/**
 * [lld] Private to one trimming pass. Own only marks and selected edges. Reuse the same marks for storage and
 * structure, then discard them. Check the source stamp and the bounds of each family before indexing.
 */
export class Retained {
    /** [lld] Associate the final decisions with their typed children, including a selected empty alternative. */
    constructor(body: Body, kept: Kept) {
        design();
    }

    /** [lld]
     * For a removed predicate return the statement that owns its remaining
     * verification reads. Only type tests with no other surviving operation
     * in the predicate may move to proof-only phases. Use the operation
     * itself as evidence. Retain calls, moves and checked accesses.
     */
    proofOwner(expression: ExpressionRef): StatementRef | null {
        design();
    }

    /**
     * [lld] Walk keys up to the first sure match and guards only after possible matches. A false test with
     * effects stays in place. A decided key with only verification reads is
     * no longer a semantic test. Remove the miss or end the search on a hit.
     * Preserve earlier dynamic keys and their order within a group.
     * Preserve an otherwise pure false guard if earlier keys still have effects.
     * Keep constant ids at exactly the retained indices. A key replaced by a prefix and a false
     * predicate no longer denotes an equality. No constant list survives that replacement.
     * End the search on an unconditional match. Keep a default shared by a live label and miss only once.
     */
    cases(id: StatementRef): borrow<Cases, this> {
        design();
    }

    /** [lld] True only when at least one retained predicate needs the group-local literal false. */
    needsFalse(): boolean {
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
     * [lld] Include parameters, captures and protocol locals. Retain each Unpack destination
     * of a retained spread, even a field that is only ended. Keep initialized declarations and their
     * initializer effects even if the result is unused. Storage requires a surviving installation,
     * read, write or capture. An initializer that never delivers a value still executes at its own
     * statement, with no binding or cleanup demand for a value that was never installed. The
     * declaration alone cannot mark its binding. After joining proof and typed uses, keep it when it
     * has storage, including a later write, read or capture. Drop both unused rows before numbering. A
     * proof-only temporary follows its slot's use mark. Preserve the bijection of locals and slots.
     */
    binding(id: BindingRef): boolean {
        design();
    }

    /** [lld] Include each surviving sequence's scope and the parent chain of each surviving binding. */
    scope(id: ScopeRef): boolean {
        design();
    }

    /** [lld] Lookup by the exact expression or statement decision point. Null leaves the dynamic choice intact. */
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

    /** [lld] Join typed uses with proof marks once. Resolve uninitialized declarations before numbering
     * either column so a dropped declaration leaves no binding, slot, scope mark or statement stamp of its own.
     */
    storage(this: mut<Retained>, source: Structure, slots: mut<Uint32Vector>, scopes: mut<Uint32Vector>): void {
        design();
    }

    /** [lld] True when all occurrences and phase lists can stay in this body without compaction. */
    complete(): boolean {
        design();
    }
}
