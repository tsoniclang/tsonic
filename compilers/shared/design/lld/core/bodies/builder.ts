/** [lld]
 * Owns: Dense references, phases and the simultaneous construction of body and proof rows
 * Excludes: Choosing a typed child, proving a use or interpreting a target
 *
 * Test clients move with the signatures. Keep the existing inputs, deliberately
 * malformed proof rows, ids, verification facts and assertions. In tests that
 * exercise a single proof stage, record explicit ProofOnly phases as the
 * fixture writes rows. Do not infer children from a finished block. Fixtures
 * used for closed validation or selection construct their actual children,
 * decisions and exits. ProofOnly cannot stand for a required effect.
 * Never introduce a test mode or an unsealed Body in the compiler.
 *
 * The following paths are relative to compilers/shared/test. Each stem in
 * the grouped lists ends in .tsonic.ts. The shared hand-written fixture
 * constructor lives in lowering/proof.tsonic.ts. One test project supplies
 * its stamps across all drafts, nested functions and relocations.
 *
 * evaluate/client/{bodies,builder,functions,instances,operations,references,releases,routes}
 * program/{client,machine-ends,publication,walk,entry/conversions,typing/expressions,typing/instances}
 * program/ownership/{construction,ending,forms,mutations,pattern,replay,structure,ticket,ticket/frame,ticket/tree,ticket/uses}
 * verify/{cleanup/produced,draft,model,random/observations,random/placement}
 * evaluate/build.mjs and verify/bodies.mjs pass the test project to the draft.
 * ticket/tree writes the named calls, loop, wait, protected region and
 * finalizer of the Ticket examples alongside their proof. Each test project
 * shares its stamp source with the entry, hook and driver and keeps it for
 * selection. A standalone reader may discard its source after construction.
 * Verification homes and error slots added after sealing stay with verification.
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Block } from "../storage/block.js";
import { Body, BodyRows, type Result } from "./body.js";
import { type LoopId, type ScopeId } from "../storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import { type PlaceId } from "../storage/place.js";
import { type SlotId, type SlotName } from "../storage/slot.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { BindingRef, BodyStamp, ExpressionRef, Phase, Point, ScopeRef, StatementRef } from "./structure.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "./links.js";
import type { StatementKind } from "./statements.js";
import type { ExpressionKind } from "./expressions.js";
import type { Target } from "../operations/call.js";

/** [lld] Bind the spelling, lifetime and mutability to the statement that introduces this local. */
export class LocalDeclaration implements ImplicitlyCopyable {
    readonly name: SlotName | null;
    readonly scope: ScopeId;
    readonly mutable: boolean;
    readonly declaration: StatementRef;

    constructor(name: SlotName | null, scope: ScopeId, mutable: boolean, declaration: StatementRef) {
        design();
    }
}

/** [lld]
 * One stack for written and generated occurrences. Reserve dense references
 * on entry, before the first child or phase. Close in nesting order and move
 * each completed row into its reserved position. Release the ready prefix
 * of each family in order. Never revisit children or proof blocks to link them.
 * Discard an interrupted builder whole. A missing row is never a dummy node.
 */
export class Builder {
    rows: BodyRows;
    readonly root: ScopeId;

    /** [lld]
     * Register the root proof scope with no parent. The first open statement
     * must be the root sequence. Inputs and captures need no declaration.
     */
    constructor(owner: BodyStamp) {
        design();
    }

    /** [lld]
     * Reserve a fresh statement under the current child role, even for an
     * empty body, a generated binding or a later use of the same typed row.
     */
    statement(this: mut<Builder>, origin: Origin): StatementRef {
        design();
    }

    /** [lld] Capture the exact place once on the open statement before evaluating the value. */
    destination(this: mut<Builder>, place: PlaceId): void {
        design();
    }

    /** [lld] Enter an evaluated expression. Save its result type with its own site. */
    expression(this: mut<Builder>, origin: Origin, type: TypeId): ExpressionRef {
        design();
    }

    /** [lld]
     * Append the next semantic phase of the innermost open occurrence.
     * Distinct observations and checks get distinct points, even when no
     * proof operation is needed or a later phase has the same kind.
     */
    point(this: mut<Builder>, phase: owned<Phase>): Point {
        design();
    }

    /** [lld] Count the phases already assigned to the innermost open occurrence. */
    phaseCount(): uint32 {
        design();
    }

    /** [lld]
     * A read or projection keeps the unique Acquire point of its open site,
     * null if absent. For indexed access begin after the bound check.
     * Earlier acquisitions supply the length, never the element.
     */
    acquisition(after: Point | null): Point | null {
        design();
    }

    /** [lld]
     * Observe the result before its Test. Reserve one Test on the evaluating
     * child before it closes. Keep this
     * point outstanding until the corresponding choice is appended after
     * its blocks, even for an empty pair. An arm cannot consume a sibling's
     * decision. Reject a second decision on the same evaluated child.
     */
    decision(this: mut<Builder>): Point {
        design();
    }

    /** [lld]
     * Fill exactly the open statement. Children already have their final
     * references, including references from jumps to an enclosing loop.
     */
    endStatement(this: mut<Builder>, id: StatementRef, kind: owned<StatementKind<Child, Pause, Point>>): void {
        design();
    }

    /** [lld]
     * Every expression has an Observe at formation, including a literal or
     * binding read without proof work. Preserve an explicit observation.
     * Otherwise supply it at the result, before a decision or at closure.
     * Never use the parent's take as the child's observation. An open
     * scalar retains both operands until substitution selects its form.
     */
    endExpression(
        this: mut<Builder>,
        id: ExpressionRef,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
    ): void {
        design();
    }

    /** [lld]
     * Add the lexical edge when allocating the proof scope. Use the actual
     * enclosing scope even for a delayed arm or the next iteration.
     */
    scope(this: mut<Builder>, parent: ScopeId): ScopeId {
        design();
    }

    /** [lld] Read the identity registered at scope allocation in this builder. */
    scopeRef(scope: ScopeId): ScopeRef {
        design();
    }

    /** [lld] Read the unique local created with a slot. Keep both ids distinct. */
    binding(slot: SlotId): BindingRef {
        design();
    }
    /** [lld] Allocate the proof loop. The lowering frame pairs it with its statement. */
    loop(this: mut<Builder>): LoopId {
        design();
    }

    /** [lld] Keep formal order, spelling and root scope, including an implicit receiver. */
    input(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        design();
    }

    /** [lld] Register an enclosing value as a new binding of this body in capture order. */
    capture(this: mut<Builder>, type: TypeId, content: PassingMode, name: SlotName): SlotId {
        design();
    }

    /** [lld] Bind the source name or generated part to its declaring statement and scope. */
    local(this: mut<Builder>, type: TypeId, content: PassingMode, local: LocalDeclaration): SlotId {
        design();
    }

    /** [lld] Create the unnamed root binding retained across finalizers. */
    result(this: mut<Builder>, type: TypeId, content: PassingMode): SlotId {
        design();
    }

    /** [lld] Create an unnamed value in its evaluation scope, including saved selectors. */
    temporary(this: mut<Builder>, type: TypeId, scope: ScopeId): SlotId {
        design();
    }

    /** [lld] Bind a supporting place in the scope of the loan and preserve the access mode. */
    loan(
        this: mut<Builder>,
        type: TypeId,
        access: PassingMode,
        scope: ScopeId,
        declaration: StatementRef | null,
    ): SlotId {
        design();
    }

    /** [lld] Register loop storage that lives across requests in the enclosing scope. */
    kept(this: mut<Builder>, type: TypeId, content: PassingMode, scope: ScopeId): SlotId {
        design();
    }

    /** [lld] Start a proof place at its binding without evaluating a second read. */
    place(this: mut<Builder>, slot: SlotId): PlaceId {
        design();
    }

    /** [lld]
     * Require a point of the current occurrence or the matching deferred
     * decision of a tested child. Consume the latter once. Take the next zero-based
     * ordinal of that phase, record the pair through BodyRows.record, then
     * append the returned id to the current proof block. No default point.
     */
    append(
        this: mut<Builder>,
        block: mut<IdList<OperationRow>>,
        origin: Origin,
        operation: owned<Operation>,
        point: Point,
    ): OperationId {
        design();
    }

    /** [lld]
     * Require a closed root and no outstanding rows or decisions. Seal once
     * without walking operations, then transfer inputs, captures and rows.
     */
    finish(this: owned<Builder>, root: Block, result: Result | null): Body {
        design();
    }
}
