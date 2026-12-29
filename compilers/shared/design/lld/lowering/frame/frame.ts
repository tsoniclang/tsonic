/** [lld]
 * Owns: Local slots, current scopes and target loop identities
 * Excludes: Source lookup
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { type Body } from "../../core/bodies/body.js";
import { Builder } from "../../core/bodies/builder.js";
import type { CopyTarget, EvaluationTarget, Target } from "../../core/operations/call.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import { Origin, type OriginRole } from "../../core/storage/origin.js";
import type { Step } from "../../core/storage/place.js";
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
    readonly numbers: borrow<Numbers, numbers>;
    readonly inputs: List<Enclosed>;

    constructor(numbers: Numbers, inputs: owned<List<Enclosed>>) {
        design();
    }
}

export interface Targets {
    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget;
    copy(type: TypeId): InstanceId | CopyTarget | null;
    resize(list: TypeId): InstanceId | null;
    call(target: Selected, quotes: NodeId | null): Target;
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
    readonly fragment: boolean;
    readonly output: BodyResult;
    readonly object: SlotId | null;

    constructor(
        body: TypedBody | BodyResult,
        around: Surroundings,
        targets: Targets,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ) {
        design();
    }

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

    loop(): LoopId | null {
        design();
    }

    loopBehind(passed: uint32): LoopId {
        design();
    }

    declare(this: mut<Frame>, id: LocalId, local: Local): void {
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

    beginExpression(this: mut<Frame>): void {
        design();
    }

    endExpression(this: mut<Frame>, origin: Origin): void {
        design();
    }

    temporary(this: mut<Frame>, type: TypeId): SlotId {
        design();
    }

    emit(this: mut<Frame>, origin: Origin, operation: Operation): OperationId {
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

    finish(this: owned<Frame>): Body {
        design();
    }
}
