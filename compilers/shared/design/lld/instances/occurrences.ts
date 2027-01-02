/** [lld]
 * Owns: Translate typed references, phases and the operation-to-point correspondence in one body rewrite
 * Excludes: Inferring children from operations, deciding reachability and publishing verified events
 *
 * Use the two existing passes. Relocation changes meanings with the original operation numbering. Renumbering
 * compacts the retained rows and splits converted reads. Each pass has a fresh destination owner, including a
 * one-to-one application. The tables live only until the new Structure is attached. Never store the source,
 * the maps or these working tables in a result. The destination owns its only link column from the first append.
 *
 * Reserve dense family positions before filling rows. Follow explicit replacements of folded nodes, including
 * a chain of nested folds, once per reference with a work list. Check the source owner even on identity maps.
 * Reject absent or cyclic replacements, an out-of-range phase, a dangling binding or loop target and a broken
 * scope parent. A Leave on a retained statement remains a structural
 * point if compaction removes its operation. A sequence still names its
 * fallthrough and a return or throw still names the take of its operand.
 * Preserve the point without restoring the impossible transfer.
 * A shared Origin, type, literal or callee is never a key for matching occurrences.
 */

import { design } from "../design.js";
import type { List } from "../platform/list.js";
import type { Body, BodyRows, PhaseShift } from "../core/bodies/body.js";
import type { Child, Link, Pause, Site, Structure } from "../core/bodies/links.js";
import type {
    BindingRef,
    BodyStamp,
    ExpressionRef,
    Occurrence,
    Point,
    ScopeRef,
    StatementRef,
} from "../core/bodies/structure.js";
import type { OperationId } from "../core/operations/operation.js";
import type { borrow, mut, uint32 } from "../platform/core.js";
import type { Relocation } from "./relocate.js";
import type { Renumbering } from "./retention/renumber.js";
import type { SharedFields } from "./shared-fields.js";

/** [lld] The borrowed inputs to the one-to-one rewrite, shared with operation substitution. */
export class Specialization {
    /** [lld] The closed types and field selection used by place normalization. */
    readonly fields: borrow<SharedFields, fields>;

    /** [lld] Existing application evidence, including any closure-specific answers. */
    readonly map: borrow<Relocation, map>;

    /** [lld] Lend these two inputs only while rewriting this body. */
    constructor(fields: SharedFields, map: Relocation) {
        design();
    }
}

/** [lld] One immutable lookup after assigning destination positions for every surviving family and phase. */
export class Occurrences {
    /** [lld] The fresh destination stamp. Reject use of another reservation at write time. */
    readonly owner: BodyStamp;
    /** [lld] For a compacted application, publish only differences between planned local
     * phases and the corresponding phases of the whole template. Record the input at
     * reservation, including for an operation-free phase. Distinguish a new conversion
     * from the original access. For a folded parent keep its point at the actual surviving
     * child. Compose with any previous projection. Keep separate evidence of a removed
     * phase at a retained occurrence. Exclude inserted conversions and generated suffixes.
     * Publish no layout, offset, link index or operation number. */
    shifts(body: Body, omitted: mut<List<Point>>): List<PhaseShift> {
        design();
    }
    /** [lld] Source of typed children and old links. Release this borrow before handing off the new body. */
    readonly source: borrow<Structure, source>;

    /** [lld] Exactly one translation applies. Substitution leaves slot numbers intact, tidy leaves type ids intact. */
    readonly change: borrow<Specialization | Renumbering, change>;

    /**
     * [lld] Before the first append copy only the fresh destination stamp from rows.owner. Do not retain a
     * borrow of rows. Reserve rows, index old links by node, phase and ordinal, and plan new positions from
     * the source and the selected change. A one-to-one substitution keeps each linked position reserved
     * even if its meaning changes. A compaction uses the exact decisions, widths and first ids in Renumbering.
     * Require a fresh owner, one old link per input operation and unique contiguous ordinals at each point.
     * Preserve the order of references within a phase even when operations for another phase intervene.
     * When a background transfer is erased, omit its handoff and use the forwarded operand at
     * the enclosing delivery. Retain the operand's own invocation and its failure point.
     */
    constructor(source: Body, rows: BodyRows, change: Specialization | Renumbering) {
        design();
    }

    /** [lld] Resolve a retained statement, including forward loop targets and unwrapped protection bodies. */
    statement(id: StatementRef): StatementRef {
        design();
    }

    /** [lld] Resolve the surviving expression for this use. Repeated equal expressions stay distinct. */
    expression(id: ExpressionRef): ExpressionRef {
        design();
    }

    /** [lld] Translate a local identity independently of its source name and backing slot. */
    binding(id: BindingRef): BindingRef {
        design();
    }

    /** [lld] Resolve the lexical parent or local scope in the same owner as its sequence. */
    scope(id: ScopeRef): ScopeRef {
        design();
    }

    /** [lld] Resolve both the owner occurrence and the phase position. Reject a reference to an erased event. */
    point(value: Point): Point {
        design();
    }

    /** [lld] Relocate an arm's staging or decision point. Return null only for an erased phase. */
    labelPoint(value: Point): Point | null {
        design();
    }

    /**
     * [lld] Translate the child and its actual take, which may belong to a different node. Preserve the
     * committed passing mode unless the chosen operation changes that use. For a widened read the parent
     * takes the converted result. The original Acquire still names the first
     * operation of a split read, including a cast taking its base. Only the
     * converted value follows the new Convert point. A borrow keeps its
     * access and backing through the conversion.
     * For an invocation followed by widening, the call point must
     * continue to name Invoke. The conversion gets its own point
     * after the call. It cannot run on the failure edge.
     * Relocate Child.convert independently of the take, including the
     * Install replacing an identity widening. Clear it only when the
     * actual preparation was eliminated. Never transfer it to a
     * sibling, to the enclosing Prefix or to a split read's producer.
     * Translate Child.decision separately from take. Clear it on a folded edge. A surviving test stays
     * on its evaluating child, even when both successor blocks are empty.
     * If folding removes the truth slot and its Install, the retained evaluation hands off at the
     * completion that replaces Test. For a decided predicate whose evaluation
     * still controls a loop or label, keep the original Test and hand off
     * directly there when the truth installation was erased. Require proof
     * of the original choice before translating a missing Install.
     * A surviving Install remains the take.
     */
    child(value: Child): Child {
        design();
    }

    /** [lld] Move suspend, resume and close independently, including delegation and cursor requests. */
    pause(value: Pause): Pause {
        design();
    }

    /**
     * [lld] After appending, fill the reserved phase positions with their actual meanings and original origin.
     * A replaced invoke has the phase of the replacement. A constant
     * Write at Literal.install uses Install. A module-constant Copy uses
     * Observe. A computation with neither completes there. Preserve the
     * later observation of the child's value at its original point.
     * When specialization
     * reduces a widening to a write, the value is installed in the result temporary at that same point.
     * For a proven present extraction the linked presence check selects the arm (SelectPlace).
     * It does not observe the payload. Keep the subsequent copy at Observe or the named transfer at Acquire.
     * A retained proof transfer alone uses ProofOnly. Omit discarded events. Preserve structural points needing no operation.
     * When a folded predicate loses its computation but keeps the evaluating
     * expression, keep the input handoff at that point without the operation. A width-two
     * read has observation then conversion at that use before its consumer. Later positions already include
     * that insertion. Reading a linked operation must never change an assigned position.
     */
    site(id: Occurrence, rows: BodyRows): Site {
        design();
    }

    /**
     * [lld] Exact produced operation for a linked input point and ordinal. Read a closing decision such as
     * the chosen operator here. No predecessor search, adjacency rule or scan for a matching instruction.
     */
    operation(point: Point, position: uint32): OperationId {
        design();
    }

    /**
     * [lld] Direct link for the open computation or type test of this expression, indexed from the input Body
     * during reservation. Null for an expression without such work. Never infer it from adjacent operations.
     */
    computation(id: ExpressionRef): OperationId | null {
        design();
    }

    /**
     * [lld] Supply this link to BodyRows.record with the operation itself. Offset zero names the ordinary
     * replacement, offset one only the new Convert after a split read or call. Reject any offset outside the width.
     * Use the dense surviving ordinal in the new phase. Require record to return the original operation id
     * in substitution or first(id)+offset in tidy. There is no second output list and no later relinking.
     */
    link(id: OperationId, offset: uint32): Link {
        design();
    }
}
