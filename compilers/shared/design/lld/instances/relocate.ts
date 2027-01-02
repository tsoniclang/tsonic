/** [lld]
 * Owns: Translate operand and target ids between a template and its instance
 * Excludes: Forming types
 * Map selected targets through the same requirement list, retaining specialization and operand order.
 * Materialize a string as a TextConstant and a numeric, boolean or character value as a
 * ScalarConstant. Never reinterpret a payload according to its printed text.
 * Index the projected target and result conversion by retained body and operation. Track each prepared temporary view in that body. Translation of an ordinary target remains independent of both.
 */

import { IdList } from "../base/identity/list.js";
import { design } from "../design.js";
import { MemoryOrder, type OrderArgument } from "../types/builtins/orders.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { EvaluationTarget, type Target } from "../core/operations/call.js";
import { type Constant, type ConstantId } from "../core/storage/constant.js";
import {
    type ClosureId,
    type DeliveryId,
    type ExternalId,
    type InstanceId,
    type ModuleConstantId,
} from "../core/storage/key.js";
import type { Operand, Taken } from "../core/storage/place.js";
import type { NumericBits } from "../platform/bits.js";
import { type mut, type uint32, type ImplicitlyCopyable } from "../platform/core.js";
import type { Types } from "../types/formation/formation.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { Witnesses } from "./witnesses.js";
import type { QuoteRef, Quotation } from "../types/formation/quotations.js";

export class ProjectedCall implements ImplicitlyCopyable {
    readonly target: InstanceId | ExternalId;
    readonly widen: TypeId | null;
    constructor(target: InstanceId | ExternalId, widen: TypeId | null) {
        design();
    }
}

export class Relocation {
    types: PairIndex;
    /** [lld] Open union and written alternative to projected type, per application. */
    armImages: PairIndex | null;
    copies: PairIndex;
    targets: PairIndex;
    witnesses: Witnesses;
    externals: PairIndex;
    deliveries: PairIndex;
    matches: PairIndex;
    constants: PairIndex;
    closures: PairIndex;
    quotes: IdList<Quotation>;

    constructor() {
        design();
    }

    /** [lld] Collect all three reasons from the completed application. One view and the
     * selection that prepared it count independently even when they concern one call. */
    omissions(): uint32 {
        design();
    }

    select(this: mut<Relocation>, body: uint32, position: uint32, call: ProjectedCall): void {
        design();
    }
    selected(position: uint32): ProjectedCall | null {
        design();
    }
    prepare(this: mut<Relocation>, body: uint32, slot: uint32, type: TypeId): void {
        design();
    }
    view(slot: uint32): TypeId | null {
        design();
    }

    prove(this: mut<Relocation>, position: uint32): void {
        design();
    }
    fails(position: uint32, possible: boolean): boolean {
        design();
    }

    type(id: TypeId): TypeId {
        design();
    }

    quotation(id: QuoteRef): QuoteRef {
        design();
    }

    begin(this: mut<Relocation>, arrow: ClosureId | null, body: uint32): void {
        design();
    }

    instance(id: InstanceId): InstanceId {
        design();
    }

    external(id: ExternalId): ExternalId {
        design();
    }

    delivery(id: DeliveryId): DeliveryId | null {
        design();
    }

    declared(id: InstanceId | ExternalId): InstanceId | ExternalId {
        design();
    }

    supply(this: mut<Relocation>, target: EvaluationTarget, answer: ConstantId | ModuleConstantId): void {
        design();
    }

    supplied(target: EvaluationTarget): boolean {
        design();
    }

    supplyMade(this: mut<Relocation>, target: EvaluationTarget, body: InstanceId, value: ConstantId): void {
        design();
    }

    answer(target: EvaluationTarget): ConstantId | ModuleConstantId | null {
        design();
    }

    answered(this: mut<Relocation>, target: EvaluationTarget, bits: NumericBits): void {
        design();
    }

    evaluated(this: mut<Relocation>, id: ModuleConstantId, bits: NumericBits): void {
        design();
    }

    answerValue(target: EvaluationTarget): NumericBits | null {
        design();
    }
    constantValue(id: ModuleConstantId): NumericBits | null {
        design();
    }

    captured(this: mut<Relocation>, arrow: ClosureId, position: uint32, bits: NumericBits): void {
        design();
    }

    captureValue(position: uint32): NumericBits | null {
        design();
    }

    closure(id: ClosureId): ClosureId {
        design();
    }

    /** [lld] Look up a retained literal in the same constant map as a Taken operand. Reject an absent entry. */
    /** [lld] Use the selected input domain if the literal differs from its contextual type. */
    literal(id: ConstantId, type: TypeId): TypeId {
        design();
    }

    constant(id: ConstantId): ConstantId {
        design();
    }

    taken(value: Taken): Taken {
        design();
    }
    operand(value: Operand): Operand {
        design();
    }

    projectOrder(types: Types, value: OrderArgument): MemoryOrder {
        design();
    }

    copy(type: TypeId, converting: boolean): InstanceId | null {
        design();
    }

    target(types: Types, target: Target): Target {
        design();
    }

    value(this: mut<Relocation>, types: Types, id: ConstantId, row: Constant): Constant {
        design();
    }
}
