/** [lld]
 * Data and work: Binder constraints and implication
 * Index each operator requirement by the constrained binder and operation. Keep the ordered
 * right type and result as type identities. The binder supplies the left type. Compare after
 * substitution. Equal requirements share one proof. Distinct right types can coexist.
 * Do not derive a scalar set, a copy right, a storage fact or a thread guarantee from this row.
 * Record unconditional class declarations separately from trust. A checked declaration
 * still needs the structural proof. A conditional promise still needs its premises.
 * Excludes: collecting source claims
 */

import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import { design } from "../../design.js";
import type { HiddenStorage } from "../../source/facts.js";
import { type ThreadCapability, type TransferCapability } from "../../names/declarations/standard.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { ScalarSet } from "../builtins/open-numbers.js";
import { type TypeId, type TypeRow } from "../rows/type-rows.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { PairIndex } from "../../base/identity/pair-index.js";

export class ThreadPromise {
    constructor(conditions: owned<PairIndex>) {
        design();
    }

    count(): uint32 {
        design();
    }
    parameter(index: uint32): uint32 {
        design();
    }
    capability(index: uint32): ThreadCapability {
        design();
    }
}

export class OperatorBound implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly operator: NumericOperator;
    readonly left: TypeId;
    readonly right: TypeId;
    readonly result: TypeId;

    constructor(site: NodeId, operator: NumericOperator, left: TypeId, right: TypeId, result: TypeId) {
        design();
    }
}

export class TypeBounds {
    constructor() {
        design();
    }

    declareOperator(this: mut<TypeBounds>, bound: OperatorBound): OperatorBound | null {
        design();
    }

    operatorAt(left: TypeId, index: uint32): OperatorBound | null {
        design();
    }

    operatorFor(left: TypeId, operator: NumericOperator, right: TypeId): OperatorBound | null {
        design();
    }

    declareStorage(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, storage: HiddenStorage): boolean {
        design();
    }

    storage(owner: DeclarationId, slot: uint32): HiddenStorage | null {
        design();
    }

    sameStorage(left: DeclarationId, right: DeclarationId, slot: uint32): boolean {
        design();
    }

    declareNonType(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    takesTypes(owner: DeclarationId): boolean {
        design();
    }

    declareKind(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, arity: uint32): void {
        design();
    }

    binderArity(owner: DeclarationId, position: uint32): uint32 {
        design();
    }

    declareEntries(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, first: uint32): void {
        design();
    }

    hasEntries(owner: DeclarationId, position: uint32): boolean {
        design();
    }

    entry(owner: DeclarationId, position: uint32, argument: uint32): uint32 {
        design();
    }

    declareStatic(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, domain: TypeId): void {
        design();
    }

    binderDomain(owner: DeclarationId, position: uint32): TypeId | null {
        design();
    }

    declarePlain(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32 | null): void {
        design();
    }

    plainBound(owner: DeclarationId, slot: uint32 | null): boolean {
        design();
    }

    arbitrary(type: TypeRow): boolean {
        design();
    }

    declareTransfer(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        slot: uint32 | null,
        capability: TransferCapability,
    ): void {
        design();
    }

    declareShape(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, record: TypeId): void {
        design();
    }

    shape(owner: DeclarationId, slot: uint32): TypeId | null {
        design();
    }

    declareNumbers(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, set: ScalarSet): void {
        design();
    }

    numbers(owner: DeclarationId, slot: uint32): ScalarSet | null {
        design();
    }

    expectDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        design();
    }
    hasDefault(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    declareDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, type: TypeId): void {
        design();
    }

    defaultType(owner: DeclarationId, slot: uint32): TypeId | null {
        design();
    }

    excludeSuspension(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    excludesSuspension(owner: DeclarationId): boolean {
        design();
    }

    declareNonNull(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        design();
    }

    nonNullBound(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    confine(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    threadBoundClass(owner: DeclarationId): boolean {
        design();
    }

    stateThread(this: mut<TypeBounds>, owner: DeclarationId, capability: ThreadCapability): void {
        design();
    }

    statesThread(owner: DeclarationId, capability: ThreadCapability): boolean {
        design();
    }

    trust(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        capability: ThreadCapability,
        conditions: owned<PairIndex>,
    ): void {
        design();
    }

    promise(owner: DeclarationId | null, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        design();
    }

    declareThread(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, requirement: ThreadCapability): void {
        design();
    }

    threadBound(owner: DeclarationId, slot: uint32, requirement: ThreadCapability): boolean {
        design();
    }

    declaredThreadBound(owner: DeclarationId, slot: uint32, requirement: ThreadCapability): boolean {
        design();
    }

    threadConstrained(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    transferBound(owner: DeclarationId, slot: uint32): TransferCapability | null {
        design();
    }

    nominal(owner: DeclarationId): TransferCapability | null {
        design();
    }
}
