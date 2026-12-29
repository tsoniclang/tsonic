import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { HiddenStorage } from "../../source/facts.js";
import { Id } from "../../base/identity/id.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import {
    implicitlyCopyable,
    sendable,
    shareable,
    type ThreadCapability,
    type TransferCapability,
} from "../../names/declarations/standard.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { ScalarSet } from "../builtins/open-numbers.js";
import { type TypeId, type TypeRow, Variable } from "../rows/type-rows.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { PairIndex } from "../../base/identity/pair-index.js";

// The position of the hidden parameter for every argument of `typefn<N>`. It has no bounds.
const openEntry: uint32 = 0xffff_ffff;

// The conditions of one trusted class claim. Positions refer to the declared type parameters.
export class ThreadPromise {
    private readonly conditions: PairIndex;

    constructor(conditions: owned<PairIndex>) {
        this.conditions = move(conditions);
    }

    count(): uint32 {
        return this.conditions.count();
    }
    parameter(index: uint32): uint32 {
        return this.conditions.leftAt(index);
    }
    capability(index: uint32): ThreadCapability {
        return this.conditions.rightAt(index) === 1 ? sendable : shareable;
    }
}

export class OperatorBound implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly operator: NumericOperator;
    readonly left: TypeId;
    readonly right: TypeId;
    readonly result: TypeId;

    constructor(site: NodeId, operator: NumericOperator, left: TypeId, right: TypeId, result: TypeId) {
        this.site = site;
        this.operator = operator;
        this.left = left;
        this.right = right;
        this.result = result;
    }
}

export class TypeBounds {
    private operations: List<OperatorBound>;
    private operatorIndex: PairIndex;
    private readonly absent: null;
    private storageSlots: PairIndex;
    private storageFacts: List<HiddenStorage>;
    private kinds: PairIndex;
    private nonTypes: PairIndex;
    // The position of the hidden parameter for the first entry of `typefn<[A, B]>`.
    private entries: PairIndex;
    private staticDomains: PairIndex;
    private sends: PairIndex | null;
    private shares: PairIndex | null;
    private exclusions: PairIndex;
    private nonNull: PairIndex;
    private confined: PairIndex;
    private stated: PairIndex;
    private trusted: PairIndex;
    private promises: List<ThreadPromise>;
    private copyRights: PairIndex;
    private plain: PairIndex;
    private claims: List<TransferCapability>;
    // The record type of a bound by shape.
    private shapes: PairIndex;
    // The scalar alternatives of a bound.
    private sets: PairIndex;
    // The parameters with a default, and the types of those that are formed.
    private defaulted: PairIndex;
    private defaults: PairIndex;

    constructor() {
        this.operations = createList<OperatorBound>();
        this.operatorIndex = new PairIndex();
        this.absent = null;
        this.storageSlots = new PairIndex();
        this.storageFacts = createList<HiddenStorage>();
        this.kinds = new PairIndex();
        this.nonTypes = new PairIndex();
        this.entries = new PairIndex();
        this.staticDomains = new PairIndex();
        this.sends = null;
        this.shares = null;
        this.exclusions = new PairIndex();
        this.nonNull = new PairIndex();
        this.confined = new PairIndex();
        this.stated = new PairIndex();
        this.trusted = new PairIndex();
        this.promises = createList<ThreadPromise>();
        this.copyRights = new PairIndex();
        this.plain = new PairIndex();
        this.claims = createList<TransferCapability>();
        this.shapes = new PairIndex();
        this.sets = new PairIndex();
        this.defaulted = new PairIndex();
        this.defaults = new PairIndex();
    }

    declareOperator(this: mut<TypeBounds>, bound: OperatorBound): OperatorBound | null {
        for (let index: uint32 = 0; ; index += 1) {
            const prior = this.operatorAt(bound.left, index);
            if (prior === null) {
                this.operatorIndex.insert(bound.left.position, index, rowCount(this.operations));
                appendRow(this.operations, bound);
                return null;
            }
            if (prior.operator.same(bound.operator) && prior.right.same(bound.right)) {
                return prior;
            }
        }
    }

    operatorAt(left: TypeId, index: uint32): OperatorBound | null {
        const at = this.operatorIndex.lookup(left.position, index);
        return at === null ? null : rowAt(this.operations, at);
    }

    operatorFor(left: TypeId, operator: NumericOperator, right: TypeId): OperatorBound | null {
        for (let index: uint32 = 0; ; index += 1) {
            const bound = this.operatorAt(left, index);
            if (bound === null || (bound.operator.same(operator) && bound.right.same(right))) {
                return bound;
            }
        }
    }

    declareStorage(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, storage: HiddenStorage): boolean {
        if (this.storageSlots.insert(owner.position, slot, rowCount(this.storageFacts)) !== null) {
            return false;
        }
        appendRow(this.storageFacts, storage);
        return true;
    }

    storage(owner: DeclarationId, slot: uint32): HiddenStorage | null {
        const index = this.storageSlots.lookup(owner.position, slot);
        return index === null ? null : rowAt(this.storageFacts, index);
    }

    sameStorage(left: DeclarationId, right: DeclarationId, slot: uint32): boolean {
        const a = this.storage(left, slot);
        const b = this.storage(right, slot);
        return a === null || b === null ? a === null && b === null : a.same(b);
    }

    // A static or constructor parameter prevents use as a constructor of ordinary types.
    declareNonType(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.nonTypes.insert(owner.position, 0, 0);
    }

    takesTypes(owner: DeclarationId): boolean {
        return this.nonTypes.lookup(owner.position, 0) === null;
    }

    declareKind(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, arity: uint32): void {
        if (arity === 0 || this.kinds.insert(owner.position, position, arity) !== null) {
            throw new Error("Invalid kind binder");
        }
    }

    binderArity(owner: DeclarationId, position: uint32): uint32 {
        return this.kinds.lookup(owner.position, position) ?? 0;
    }

    declareEntries(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, first: uint32): void {
        if (this.entries.insert(owner.position, position, first) !== null) {
            throw new Error("Duplicate entries");
        }
    }

    hasEntries(owner: DeclarationId, position: uint32): boolean {
        return this.entries.lookup(owner.position, position) !== null;
    }

    // The position of the hidden parameter that stands for an argument of the type constructor.
    entry(owner: DeclarationId, position: uint32, argument: uint32): uint32 {
        const first = this.entries.lookup(owner.position, position);
        return first === null ? openEntry : first + argument;
    }

    declareStatic(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, domain: TypeId): void {
        if (this.staticDomains.insert(owner.position, position, domain.position) !== null) {
            throw new Error("Duplicate static binder");
        }
    }

    binderDomain(owner: DeclarationId, position: uint32): TypeId | null {
        const index = this.staticDomains.lookup(owner.position, position);
        return index === null ? null : new Id<TypeRow>(index);
    }

    // Slot zero denotes the class itself. Parameters use their position plus one.
    declarePlain(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32 | null): void {
        this.plain.insert(owner.position, slot === null ? 0 : slot + 1, 0);
    }

    plainBound(owner: DeclarationId, slot: uint32 | null): boolean {
        const set = slot === null ? null : this.numbers(owner, slot);
        if (set !== null) {
            return set.numeric();
        }
        return this.plain.lookup(owner.position, slot === null ? 0 : slot + 1) !== null;
    }

    // A type parameter or its application, if a value of any type can be there.
    arbitrary(type: TypeRow): boolean {
        if (!type.kind().open()) {
            return false;
        }
        const shape = type.shape;
        if (!is<Variable>(shape) || shape.asked) {
            return true;
        }
        // A finite scalar set cannot contain a loan, even when it includes non-Plain text.
        return (
            this.numbers(shape.declaration, shape.position) === null &&
            !this.plainBound(shape.declaration, shape.position)
        );
    }

    private transfer(owner: DeclarationId, key: uint32): TransferCapability | null {
        const claim = this.copyRights.lookup(owner.position, key);
        return claim === null ? null : rowAt(this.claims, claim);
    }

    declareTransfer(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        slot: uint32 | null,
        capability: TransferCapability,
    ): void {
        const key: uint32 = slot === null ? 0 : slot + 1;
        if (this.copyRights.insert(owner.position, key, rowCount(this.claims)) !== null) {
            throw new Error("Duplicate transfer bound");
        }
        appendRow(this.claims, capability);
    }

    declareShape(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, record: TypeId): void {
        if (this.shapes.insert(owner.position, slot, record.position) !== null) {
            throw new Error("Duplicate shape");
        }
    }

    shape(owner: DeclarationId, slot: uint32): TypeId | null {
        const index = this.shapes.lookup(owner.position, slot);
        return index === null ? null : new Id<TypeRow>(index);
    }

    declareNumbers(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, set: ScalarSet): void {
        if (this.sets.insert(owner.position, slot, set.bits) !== null) {
            throw new Error("Duplicate scalar bound");
        }
    }

    numbers(owner: DeclarationId, slot: uint32): ScalarSet | null {
        const bits = this.sets.lookup(owner.position, slot);
        return bits === null ? null : new ScalarSet(bits);
    }

    // A default is written. Its type comes later, and never if it has a finding.
    expectDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        this.defaulted.insert(owner.position, slot, 0);
    }
    hasDefault(owner: DeclarationId, slot: uint32): boolean {
        return this.defaulted.lookup(owner.position, slot) !== null;
    }

    declareDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, type: TypeId): void {
        if (this.defaults.insert(owner.position, slot, type.position) !== null) {
            throw new Error("Duplicate default");
        }
    }

    defaultType(owner: DeclarationId, slot: uint32): TypeId | null {
        const index = this.defaults.lookup(owner.position, slot);
        return index === null ? null : new Id<TypeRow>(index);
    }

    excludeSuspension(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.exclusions.insert(owner.position, 0, 0);
    }

    excludesSuspension(owner: DeclarationId): boolean {
        return this.exclusions.lookup(owner.position, 0) !== null;
    }

    declareNonNull(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        this.nonNull.insert(owner.position, slot, 0);
    }

    nonNullBound(owner: DeclarationId, slot: uint32): boolean {
        return this.numbers(owner, slot) !== null || this.nonNull.lookup(owner.position, slot) !== null;
    }

    confine(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.confined.insert(owner.position, 0, 0);
    }

    threadBoundClass(owner: DeclarationId): boolean {
        return this.confined.lookup(owner.position, 0) !== null;
    }

    stateThread(this: mut<TypeBounds>, owner: DeclarationId, capability: ThreadCapability): void {
        this.stated.insert(owner.position, capability.send ? 1 : 0, 0);
    }

    statesThread(owner: DeclarationId, capability: ThreadCapability): boolean {
        const promise: borrow<ThreadPromise | null> = this.promise(owner, capability);
        if (promise !== null) {
            return promise.count() === 0;
        }
        return this.stated.lookup(owner.position, capability.send ? 1 : 0) !== null;
    }

    trust(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        capability: ThreadCapability,
        conditions: owned<PairIndex>,
    ): void {
        if (this.trusted.insert(owner.position, capability.send ? 1 : 0, rowCount(this.promises)) !== null) {
            throw new Error("Duplicate thread promise");
        }
        appendRow(this.promises, new ThreadPromise(move(conditions)));
    }

    promise(owner: DeclarationId | null, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        if (owner === null) {
            return this.absent;
        }
        const index = this.trusted.lookup(owner.position, capability.send ? 1 : 0);
        if (index === null) {
            return this.absent;
        }
        return rowAt(this.promises, index);
    }

    declareThread(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, requirement: ThreadCapability): void {
        if (requirement.send) {
            if (this.sends === null) {
                this.sends = new PairIndex();
            }
            this.sends.insert(owner.position, slot, 0);
        } else {
            if (this.shares === null) {
                this.shares = new PairIndex();
            }
            this.shares.insert(owner.position, slot, 0);
        }
    }

    // Each admitted scalar can be sent, shared and copied.
    threadBound(owner: DeclarationId, slot: uint32, requirement: ThreadCapability): boolean {
        return this.numbers(owner, slot) !== null || this.declaredThreadBound(owner, slot, requirement);
    }

    declaredThreadBound(owner: DeclarationId, slot: uint32, requirement: ThreadCapability): boolean {
        if (requirement.send) {
            return this.sends !== null && this.sends.lookup(owner.position, slot) !== null;
        }
        return this.shares !== null && this.shares.lookup(owner.position, slot) !== null;
    }

    threadConstrained(owner: DeclarationId, slot: uint32): boolean {
        return this.threadBound(owner, slot, sendable) || this.threadBound(owner, slot, shareable);
    }

    transferBound(owner: DeclarationId, slot: uint32): TransferCapability | null {
        return this.numbers(owner, slot) !== null ? implicitlyCopyable : this.transfer(owner, slot + 1);
    }

    nominal(owner: DeclarationId): TransferCapability | null {
        return this.transfer(owner, 0);
    }
}
