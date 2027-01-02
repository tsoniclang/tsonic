/** [lld]
 * Keep the original template stamp and the ordered open types of slots, expressions and the result during substitution. These describe spelling only. Never use them to change the checked operations or to recover an inferred call choice.
 * Owns: `BodyRows`, which lowering fills, and `Body`, which owns them afterwards
 * Removing an operation never removes the open type of another one. Each surviving slot, step and expression retains its original type in its new position. A call key follows its expression. Branch sources stay in the template and destinations follow operation boundaries.
 * Excludes: facts found by verify
 * Only a template associates an inferred binder with a prepared input row. During selection the same row can also carry the closed members still live. Do not copy either into a published body.
 */

import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { BodyStamp, Point, StatementRef } from "./structure.js";
import type { ExpressionRow, Link, Local, ScopeRow, StatementRow, Structure } from "./links.js";
import type { List } from "../../platform/list.js";
import type { Id } from "../../base/identity/id.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Block } from "../storage/block.js";
import type { Capture } from "../operations/build.js";
import { type LoopMark, rootScope, type ScopeId, type ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import type { NamedElement } from "../operations/parts.js";
import type { MemberField, Place, Step, Taken } from "../storage/place.js";
import { Pool } from "../storage/pool.js";
import { Run, type BodyPool } from "../storage/run.js";
import type { InstanceKey, OverloadKey, RequirementKey } from "../storage/key.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { PassingMode, TypeId, TypeRow } from "../../types/rows/type-rows.js";

/** [lld] A decision from the original ordered operations. The destination is the retained
 * decision or the boundary of its selected arm in the resulting operations.
 * A subject names the open type tested at source. Only these answers participate in an open proof.
 * A folded fork has no subject and describes the closed projection alone. */
export class Branch implements ImplicitlyCopyable {
    readonly source: uint32;
    readonly destination: uint32;
    readonly yes: boolean;

    readonly subject: TypeId | null;

    readonly point: Point;
    constructor(source: uint32, destination: uint32, yes: boolean, subject: TypeId | null, point: Point) {
        design();
    }
}

/** [lld] Independent reasons that an application lacks a direct correspondence on one or more paths.
 * They record the limits of the proof and never authorize additional bodies. */
export const omittedQuotes: uint32 = 1;
export const omittedView: uint32 = 2;
export const omittedSelection: uint32 = 4;

/** [lld] Strongest additional work on an owned slot of a written form.
 * Zero means no added duty. A physical end must preserve occupancy and
 * the place without implying an operation on the stored value. */
export const joinedStorage: uint32 = 1;
export const joinedRelease: uint32 = 2;
export const joinedFallible: uint32 = 3;

/** [lld] Open subject of a typeid literal at its current expression position.
 * Store only parameter-dependent sites, in increasing expression order. */
export class TypeIdentity implements ImplicitlyCopyable {
    readonly expression: uint32;
    readonly subject: TypeId;

    constructor(expression: uint32, subject: TypeId) {
        design();
    }
}

/** [lld] A point of the whole template and whether the planner added a conversion to it.
 * An explicit conversion in the source is an original phase. */
/** [lld] A partition of the original type at a point that was already narrowed.
 * Store either the Boolean answer or the matched members as one interned type. */
export class WholeTest implements ImplicitlyCopyable {
    readonly point: Point;
    readonly constant: boolean | null;
    readonly matched: TypeId | null;
    constructor(point: Point, constant: boolean | null, matched: TypeId | null) {
        design();
    }
}

export class PhaseOrigin implements ImplicitlyCopyable {
    readonly point: Point;
    readonly conversion: boolean;
    constructor(point: Point, conversion: boolean) {
        design();
    }
}

/** [lld] Changed correspondence only. The destination is a local survivor of the same
 * family as origin.point.node, at this position and phase. Keep statement rows first,
 * then expression rows, each in increasing order of local position and phase.
 */
export class PhaseShift implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly phase: uint32;
    readonly origin: PhaseOrigin;
    constructor(position: uint32, phase: uint32, origin: PhaseOrigin) {
        design();
    }
}

/** [lld] Retain an open scalar operation at its declared expression, including the
 * original second operand type. A bare compile-time term has no operator. */
export class CalculationSite implements ImplicitlyCopyable {
    readonly expression: uint32;
    readonly subject: TypeId;
    readonly operation: OpenOperation | null;
    readonly right: TypeId | null;

    constructor(expression: uint32, subject: TypeId, operation: OpenOperation | null, right: TypeId | null) {
        design();
    }
}

/** [lld] The original numbers of the slots, expressions, statements and bindings that survived.
 * A null column means that no number in the surviving prefix changed. A present column holds
 * every survivor in increasing order. Counts exclude empty blocks and locals added after selection.
 * An application owns its columns even after the selected part of a template goes out of scope.
 */
export class TemplatePositions {
    /** [lld] Required even for identity. This stamp belongs to the body at the same path in Template.whole.
     * An empty phase list certifies that every surviving phase kept its number and owner occurrence. */
    readonly owner: BodyStamp;
    tests: List<WholeTest>;
    /** [lld] Original phases removed from retained occurrences by checked compaction.
     * A surviving occurrence and its surviving phases are independent facts. */
    omitted: List<Point>;
    readonly phases: List<PhaseShift>;
    readonly slots: Uint32Vector | null;
    readonly expressions: Uint32Vector | null;
    readonly statements: Uint32Vector | null;
    readonly bindings: Uint32Vector | null;
    readonly statementCount: uint32;
    readonly bindingCount: uint32;
    constructor(
        owner: BodyStamp,
        phases: owned<List<PhaseShift>>,
        slots: owned<Uint32Vector | null>,
        expressions: owned<Uint32Vector | null>,
        statements: owned<Uint32Vector | null>,
        bindings: owned<Uint32Vector | null>,
        statementCount: uint32,
        bindingCount: uint32,
    ) {
        design();
    }
    copy(): TemplatePositions {
        design();
    }
}

/** [lld] The open terms read by a verified operand, indexed at its evaluation in this path. */
export class EvaluationInputs {
    readonly expression: uint32;
    readonly terms: IdList<TypeRow>;
    constructor(expression: uint32, terms: owned<IdList<TypeRow>>) {
        design();
    }
}

export class TemplateTypes {
    /** [lld] Find a change for a checked local point in the plan. Null means the phase
     * kept its number at the corresponding source occurrence. The caller applies the
     * occurrence columns even in that case. */
    shift(statement: boolean, position: uint32, phase: uint32): PhaseOrigin | null {
        design();
    }
    /** [lld] Counts of declared statements and bindings before any generated suffix. */
    readonly statementCount: uint32;
    readonly bindingCount: uint32;
    /** [lld] Position in the body at `path` in the whole template. Reject a generated or missing slot. */
    sourceSlot(position: uint32): uint32 {
        design();
    }
    /** [lld] Position in that same body. Reject an expression without an original. */
    sourceExpression(position: uint32): uint32 {
        design();
    }
    /** [lld] Reject a statement outside the declared prefix, including a generated empty block. */
    sourceStatement(position: uint32): uint32 {
        design();
    }
    /** [lld] Reject a binding outside the declared prefix. A binding is not a slot number. */
    sourceBinding(position: uint32): uint32 {
        design();
    }
    /** [lld] Inverse lookups take a checked original number in this template path. Find an
     * exact match in the retained prefix. A position in a gap or beyond that prefix is absent.
     * The caller validates the stamp, path and extent of the source before doing the lookup.
     */
    localSlot(source: uint32): uint32 | null {
        design();
    }

    localExpression(source: uint32): uint32 | null {
        design();
    }
    localStatement(source: uint32): uint32 | null {
        design();
    }
    localBinding(source: uint32): uint32 | null {
        design();
    }
    /** [lld] The position of the body in Template.whole. Zero is the function. Arrows keep their positions across selections. */
    readonly path: uint32;
    /** [lld] The exact phases with removal evidence, in coordinates of Template.whole. */
    /** [lld] A retained source phase can move to a different occurrence after forwarding.
     * Identify its new occurrence by kind, original position and phase in this template path. */
    forwarded(point: Point): uint32 | null {
        design();
    }

    omittedPhases(): borrow<List<Point>, this> {
        design();
    }
    wholeTests(): borrow<List<WholeTest>, this> {
        design();
    }
    readonly choices: List<Branch>;
    identities: List<TypeIdentity>;
    calculations: List<CalculationSite>;
    evaluations: List<EvaluationInputs>;
    calls: List<InstanceKey | RequirementKey | OverloadKey | null>;
    /** [lld] Declared types in the original place-step prefix. Substitution appends synthesized steps outside it. The retained declared steps stay a prefix after compaction. */
    readonly steps: IdList<TypeRow>;
    readonly owner: BodyStamp;
    readonly slots: IdList<TypeRow>;
    readonly expressions: IdList<TypeRow>;
    readonly result: TypeId | null;
    /** [lld] The open result of the signature, set once for the body of a function. It differs from result for a Task. */
    signature: TypeId | null;
    /** [lld] Open union and written alternative to projected type, per application. */
    armImages: PairIndex | null;

    constructor(
        source: Body,
        path: uint32,
        choices: owned<List<Branch>>,
        steps: owned<IdList<TypeRow>>,
        slots: owned<IdList<TypeRow>>,
        expressions: owned<IdList<TypeRow>>,
        positions: owned<TemplatePositions>,
    ) {
        design();
    }
}

/** [lld]
 * A build, a substitution and a compaction each own a distinct set of rows.
 * Only the producer can seal them. No partially filled Structure escapes.
 */
export class BodyRows {
    /** [lld] Only for ordinary verification of a written form. The group combines original positions
     * in the whole template. This body reads the marks at its own slot or operation number.
     * One denotes a required end, two an end that can fail.
     * The closed application never receives the requirements of another application. */
    joined: PairIndex | null;
    template: TemplateTypes | null;
    /** [lld] Fresh project stamp shared by the structure and all its links. */
    readonly owner: BodyStamp;
    slots: Arena<Slot>;
    steps: Arena<Step>;
    members: Arena<MemberField>;
    places: Arena<Place>;
    taken: Arena<Taken>;
    captures: Arena<Capture>;
    elements: Arena<NamedElement>;
    /** [lld] Read the proof rows here. Only record can append. Never replace or pop a recorded operation. */
    operations: Arena<OperationRow>;
    scopes: Arena<ScopeMark>;
    loops: Arena<LoopMark>;
    pool: Pool<BodyPool>;

    /** [lld] Start with a fresh identity, empty proof columns and no published tree. */
    constructor(owner: BodyStamp) {
        design();
    }

    /** [lld]
     * Supply the builder with the next ordinal at this exact point. Relocation
     * supplies its translated ordinal instead. The same counter checks both.
     * Discard the construction counters at seal.
     */
    supply(this: mut<BodyRows>, input: Id<Taken>, binder: uint32, live: TypeId | null): void {
        design();
    }
    binder(input: Id<Taken>): uint32 | null {
        design();
    }
    live(input: Id<Taken>): TypeId | null {
        design();
    }
    hasSupplies(): boolean {
        design();
    }

    nextOrdinal(point: Point): uint32 {
        design();
    }

    /** [lld]
     * Append a proof row and its link in the same position. Check the owner
     * and reject a repeated or gapped ordinal before either append. Block order is independent of this dense index.
     */
    record(this: mut<BodyRows>, row: owned<OperationRow>, link: Link): OperationId {
        design();
    }

    /** [lld]
     * Transfer the completed columns and the links accumulated by record once.
     * Require an owned root, one local per slot, one scope per proof scope and
     * one link per operation. Relocation passes its new root and new columns.
     */
    seal(
        this: mut<BodyRows>,
        root: StatementRef,
        statements: owned<List<StatementRow>>,
        expressions: owned<List<ExpressionRow>>,
        bindings: owned<List<Local>>,
        scopes: owned<List<ScopeRow>>,
    ): void {
        design();
    }

    /** [lld] Does publishing this proof add any failure path beyond the selected witness? */
    joinedFailures(): boolean {
        design();
    }

    /** [lld] Domain three holds the joined duty of the value displaced by a write.
     * A loan holder's slot does not own the displaced value. */
    joinedPlace(place: Id<Place>): uint32 {
        design();
    }

    /** [lld] Domain two holds the failure of the remaining element releases at
     * this shortening operation. This is independent of the call outcome. */
    joinedRange(id: OperationId): boolean {
        design();
    }

    /** [lld] A call can fail at this exact invocation in another member.
     * Domain zero holds declared end duties and domain one holds additional failing calls. */
    joinedCall(id: OperationId): boolean {
        design();
    }

    /** [lld] Read the joined duty at the original slot of a written proof. A generated
     * home or an ordinary application has no additional obligation. */
    joinedEnd(slot: SlotId): uint32 {
        design();
    }

    /** [lld] Fail on an unsealed build. A proof-only Body cannot be constructed. */
    structure(): borrow<Structure, this> {
        design();
    }

    block(this: mut<BodyRows>, operations: IdList<OperationRow>): Block {
        design();
    }

    operation(block: Block, position: uint32): OperationId {
        design();
    }
}

export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;

    constructor(type: TypeId, content: PassingMode) {
        design();
    }
}

export class Body {
    /** [lld] Check the stamp and both bounds in this structure. Reject a body without
     * template correspondence and a point outside the declared prefix. */
    sourcePhase(at: Point): PhaseOrigin {
        design();
    }
    error: SlotId | null;
    readonly rootScope: ScopeId;
    rows: BodyRows;
    readonly inputs: Run<Slot, BodyPool>;
    readonly captures: Run<Slot, BodyPool>;
    readonly result: Result | null;
    readonly root: Block;

    /** [lld]
     * Consume sealed rows. The root block and the root statement describe
     * the same activation, including an empty function or a generated body.
     */
    constructor(
        rows: owned<BodyRows>,
        inputs: Run<Slot, BodyPool>,
        captures: Run<Slot, BodyPool>,
        result: Result | null,
        root: Block,
    ) {
        design();
    }

    /** [lld] Borrow the private correspondence retained by these exact rows. */
    /** [lld] Fail on an unsealed build. A proof-only Body cannot be constructed. */
    structure(): borrow<Structure, this> {
        design();
    }

    at<T>(run: Run<T, BodyPool>, position: uint32): Id<T> {
        design();
    }
    operation(block: Block, position: uint32): OperationId {
        design();
    }
    row(id: Id<OperationRow>): OperationRow {
        design();
    }
    slot(id: Id<Slot>): Slot {
        design();
    }
    place(id: Id<Place>): Place {
        design();
    }
    step(id: Id<Step>): Step {
        design();
    }
    taken(id: Id<Taken>): Taken {
        design();
    }
    member(id: Id<MemberField>): MemberField {
        design();
    }
    capture(id: Id<Capture>): Capture {
        design();
    }
    element(id: Id<NamedElement>): NamedElement {
        design();
    }
    slotCount(): uint32 {
        design();
    }
    operationCount(): uint32 {
        design();
    }
    scopeCount(): uint32 {
        design();
    }
    loopCount(): uint32 {
        design();
    }
    placeCount(): uint32 {
        design();
    }
}

export function bodyRows(body: Body | BodyRows): borrow<BodyRows, body> {
    design();
}
