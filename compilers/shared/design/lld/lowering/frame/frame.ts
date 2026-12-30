/** [lld]
 * Owns: Local slots, current scopes and target loop identities
 * Excludes: Source lookup
 */

import type { Quotes } from "../../types/formation/quotations.js";
import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { type Body } from "../../core/bodies/body.js";
import { Occurrences } from "./occurrences.js";
import type { BodyStamp, Phase, Point, StatementRef } from "../../core/bodies/structure.js";
import { Builder } from "../../core/bodies/builder.js";
import type { CopyTarget, EvaluationTarget, Target } from "../../core/operations/call.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { Origin, type OriginRole } from "../../core/storage/origin.js";
import type { Step, Taken } from "../../core/storage/place.js";
import { type SlotId, SlotName } from "../../core/storage/slot.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { RegionId } from "../../flow/regions.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Kind } from "../../types/domains/domains.js";
import { type PassingMode, type TypeId, type Input } from "../../types/rows/type-rows.js";
import { BodyResult, TypedBody } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import type { Local, LocalId } from "../../typing/rows/locals.js";
import type { Selected } from "../../typing/rows/targets.js";

export class Numbers {
    constructor(operand: boolean) {
        design();
    }

    add(this: mut<Numbers>, arrow: NodeId, position: uint32): void {
        design();
    }

    known(arrow: NodeId): ClosureId | null {
        design();
    }

    at(arrow: NodeId): ClosureId {
        design();
    }
}

export class Enclosed implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly name: SlotName;
    readonly region: RegionId;

    constructor(type: TypeId, content: PassingMode, name: SlotName, region: RegionId) {
        design();
    }
}

export class Surroundings {
    /** [lld] Fresh owner shared by the body and every local reference formed here. */
    readonly owner: BodyStamp;
    readonly numbers: borrow<Numbers, numbers>;
    readonly inputs: List<Enclosed>;

    constructor(owner: BodyStamp, numbers: Numbers, inputs: owned<List<Enclosed>>) {
        design();
    }
}

export interface Targets {
    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget;
    copy(type: TypeId): InstanceId | CopyTarget | null;
    resize(list: TypeId): InstanceId | null;
    call(target: Selected, quotes: Quotes | null): Target;
    target(target: Selected): InstanceId | ExternalId;
    resultAccess(target: Selected): PassingMode;
    parameter(target: Selected, position: uint32): TypeId | null;
    alternativeCount(type: TypeId): uint32;
    alternative(type: TypeId, position: uint32): TypeId;
    job(target: Selected, position: uint32): InstanceId | null;
    access(target: Selected, position: uint32): PassingMode;
    primitive(kind: Kind): TypeId;
    convertsContract(from: TypeId, to: TypeId): boolean;
    callableOnce(type: TypeId): boolean;
    input(type: TypeId, position: uint32): Input;
    output(type: TypeId): PassingMode;
    size(extent: TypeId): uint32;
    kind(type: TypeId): Kind;
    open(type: TypeId): boolean;
    delivery(from: TypeId, seen: TypeId): DeliveryId;
    receiver(node: NodeId): NodeId | null;
    span(node: NodeId): Span;
}

export function slotName(local: Local, role: OriginRole): SlotName {
    design();
}

export class Frame {
    readonly targets: borrow<Targets, targets>;
    constants: mut<Arena<Constant>, constants>;
    builder: Builder;
    /** [lld] Direct child results pending attachment in this activation. */
    occurrences: Occurrences;
    readonly fragment: boolean;
    readonly output: BodyResult;
    readonly object: SlotId | null;

    /** [lld]
     * Start one independent builder and occurrence stack per activation.
     * Inputs and captures are registered before opening the root sequence.
     */
    constructor(
        body: TypedBody | BodyResult,
        around: Surroundings,
        targets: Targets,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ) {
        design();
    }

    /** [lld]
     * Save the checked selector of this place within the current proof.
     * Its reuse is a read of the retained binding, never an occurrence lookup.
     */
    remember(this: mut<Frame>, element: ExpressionId, step: Id<Step>): void {
        design();
    }

    index(element: ExpressionId): Id<Step> {
        design();
    }

    admit(this: mut<Frame>, node: NodeId): boolean {
        design();
    }

    stopped(): boolean {
        design();
    }

    scope(): ScopeId {
        design();
    }
    openFinalizer(this: mut<Frame>): void {
        design();
    }
    closeFinalizer(this: mut<Frame>): void {
        design();
    }

    returning(this: mut<Frame>): SlotId | null {
        design();
    }

    /** [lld] Pair a new proof loop with its already open loop or traversal statement. */
    newLoop(this: mut<Frame>): LoopId {
        design();
    }

    /** [lld] Resolve break and continue through the same loop identity as the proof. */
    loopStatement(loop: LoopId): StatementRef {
        design();
    }

    /** [lld] Bind the narrowed operand of one key to its already evaluated switch subject. */
    retain(this: mut<Frame>, operand: ExpressionId, slot: SlotId): void {
        design();
    }

    /** [lld] Resolve this key operand only. All other reads use their own selected bindings. */
    retained(operand: ExpressionId): SlotId | null {
        design();
    }

    /** [lld] Record the constant of the equality whose left input is the retained subject. */
    label(this: mut<Frame>, value: ConstantId): void {
        design();
    }

    /** [lld] Return the checked label, if any, and end the substitution before the body. */
    release(this: mut<Frame>): ConstantId | null {
        design();
    }

    loop(): LoopId | null {
        design();
    }

    loopBehind(passed: uint32): LoopId {
        design();
    }

    /** [lld]
     * Allocate both the proof slot and the source binding in its naming
     * scope. For a pattern, retain the enclosing declaration through its parts.
     */
    declare(this: mut<Frame>, id: LocalId, local: Local): void {
        design();
    }

    /** [lld] Resolve a direct pattern declaration to the slot acquired for it in the enclosing scope. */
    bindPart(this: mut<Frame>, id: LocalId, input: LocalId): void {
        design();
    }

    slot(local: LocalId): SlotId {
        design();
    }

    replace(this: mut<Frame>, input: LocalId, slot: SlotId): void {
        design();
    }

    beginPattern(this: mut<Frame>): void {
        design();
    }

    endPattern(this: mut<Frame>, origin: Origin): void {
        design();
    }

    encloses(): boolean {
        design();
    }

    captured(region: RegionId): SlotId | null {
        design();
    }

    closure(arrow: NodeId): ClosureId {
        design();
    }
    knownClosure(arrow: NodeId): ClosureId | null {
        design();
    }

    /** [lld]
     * Start an expression lifetime scope under the current proof scope.
     * Nested typed occurrences within it have independent references.
     */
    beginExpression(this: mut<Frame>): void {
        design();
    }

    endExpression(this: mut<Frame>, origin: Origin): void {
        design();
    }

    /**
     * [lld] Finish the operand of a suspension at its acquisition. Transfer the one delivered value
     * to the enclosing lifetime before ending the operand scope. Constant operands need no slot.
     * An interrupted operand has no value to hand over. All other owners of that expression end here.
     */
    endOperand(this: mut<Frame>, origin: Origin, transfer: Point, value: Taken | null): Taken | null {
        design();
    }

    temporary(this: mut<Frame>, type: TypeId): SlotId {
        design();
    }

    /** [lld]
     * Create a fresh phase and append its single operation. The emitting
     * producer chooses the phase while the corresponding occurrence is open.
     */
    emit(this: mut<Frame>, origin: Origin, operation: Operation, phase: Phase): OperationId {
        design();
    }

    /** [lld]
     * Share an explicit point among the proof steps for one semantic action.
     * Each append consumes the next ordinal of that same phase. When a
     * choice follows both blocks, pass the testing child's reserved point.
     */
    emitAt(this: mut<Frame>, origin: Origin, operation: Operation, point: Point): OperationId {
        design();
    }

    begin(this: mut<Frame>, scope: ScopeId, loop: LoopId | null): void {
        design();
    }

    arm(this: mut<Frame>): void {
        design();
    }

    end(this: mut<Frame>): Block {
        design();
    }

    /** [lld]
     * Require the root to be complete and return the sealed body. Neither
     * the temporary child stack nor a typed arena survives this handoff.
     */
    finish(this: owned<Frame>): Body {
        design();
    }
}
