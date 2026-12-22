import { type PassingMode, type Partition, type TypeId } from "../types/type-rows.js";
import { IdList } from "../base/id-list.js";
import type { NumericDomain } from "../names/standard.js";
import { actDiscard, actExternalTarget, actFunctionTarget, actMethodTarget, actThrow, type ActionKind } from "./action-kinds.js";
import { type NodeList } from "../syntax/node.js";
import { type Environment } from "../types/environments.js";
import type { CoreDeclaration, CoreId } from "../names/core.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { type ArithmeticPolicy, policy } from "../types/operators.js";
import { type NumericOperator, type SlotOperator } from "../syntax/operators.js";
import { Error, type ImplicitlyCopyable, invalidRange, type mut, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import { Action } from "./action-columns.js";
import type { Initializer } from "./storage-actions.js";

export class MethodSelection implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly base: NodeId;
    readonly access: PassingMode | null;
    readonly bound: NodeId | null;
    readonly actuals: Environment | null;

    constructor(kind: ActionKind, type: TypeId, declaration: DeclarationId,
        base: NodeId, access: PassingMode | null, bound: NodeId | null, actuals: Environment | null) {
        this.actuals = actuals;
        this.bound = bound;
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.base = base;
        this.access = access;
    }

    mutatesReceiver(): boolean { return this.access !== null && this.access.mutable(); }
    takesReceiver(): boolean { return this.access !== null && this.access.owned(); }
}

export class MethodCall {
    resultCopy: boolean;
    readonly target: MethodSelection;

    constructor(target: MethodSelection) {
        this.resultCopy = false;
        if (!target.kind.same(actMethodTarget)) throw new Error("Missing method target");
        this.target = target;
    }
}

export class Construction implements ImplicitlyCopyable {
    readonly initializer: Initializer | null;

    constructor(initializer: Initializer | null) {
        this.initializer = initializer;
    }
}

export class SlotCall {
    resultCopy: boolean;
    readonly operator: NumericOperator;
    readonly declaration: DeclarationId;
    readonly signature: TypeId;
    readonly actuals: Environment | null;

    constructor(slot: SlotOperator, declaration: DeclarationId, signature: TypeId, actuals: Environment | null) {
        this.resultCopy = false;
        this.actuals = actuals;
        this.operator = slot.operation;
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class Arithmetic {
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(operator: NumericOperator, domain: NumericDomain, checked: boolean) {
        this.operator = operator;
        this.domain = domain;
        this.policy = policy(operator, domain, checked);
    }
}

export class OverflowAction implements ImplicitlyCopyable {
    readonly scope: CoreId;

    constructor(scope: CoreDeclaration) {
        if (!scope.isOverflowScope()) throw new Error("Expected overflow scope");
        this.scope = scope.id;
    }
}

export class NumericAction {
    readonly bits: NumericBits;

    constructor(bits: NumericBits) {
        this.bits = bits;
    }
}

export class ClassQualifier {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) {
        this.declaration = declaration;
    }
}

export function evaluation(kind: ActionKind, type: TypeId): Action {
    if (!kind.between(actThrow, actDiscard)) throw new Error("Invalid evaluation");
    return new Action(kind, type, 0);
}

export class ParameterAccess {
    readonly parameter: uint32;
    readonly storage: TypeId;

    constructor(parameter: uint32, storage: TypeId) {
        this.storage = storage;
        this.parameter = parameter;
    }
}

export class NamedFunction implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly slot: uint32;
    readonly actuals: Environment | null;

    constructor(kind: ActionKind, type: TypeId, declaration: DeclarationId, slot: uint32, actuals: Environment | null) {
        this.actuals = actuals;
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.slot = slot;
    }
}

export class PatternTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;
    readonly pattern: TypeId;

    constructor(signature: TypeId, operation: CoreDeclaration, pattern: TypeId) {
        this.type = signature;
        if (!operation.isPatternOperation()) throw new Error("Invalid PatternOperation identity");
        this.operation = operation.id;
        this.pattern = pattern;
    }
}

export class TypeTest {
    readonly target: PatternTarget;
    readonly partition: Partition;

    constructor(target: PatternTarget, partition: Partition) {
        this.partition = partition;
        this.target = target;
    }
}

export class ExternalCall {
    resultCopy: boolean;
    readonly target: NamedFunction;
    readonly acknowledgement: NodeId | null;

    constructor(target: NamedFunction, acknowledgement: NodeId | null) {
        this.resultCopy = false;
        this.target = target;
        if (!target.kind.same(actExternalTarget)) throw new Error("Missing external target");
        this.acknowledgement = acknowledgement;
    }
}

export class SourceCall {
    resultCopy: boolean;
    readonly target: NamedFunction;

    constructor(target: NamedFunction) {
        this.resultCopy = false;
        if (!target.kind.same(actFunctionTarget)) throw new Error("Missing source target");
        this.target = target;
    }
}

export class ValueCall {
    private exclusive: NodeList | null;
    resultCopy: boolean;
    readonly type: TypeId;
    readonly signature: TypeId;

    constructor(result: TypeId, signature: TypeId) {
        this.exclusive = null;
        this.resultCopy = false;
        this.type = result;
        this.signature = signature;
    }

    requireExclusive(this: mut<ValueCall>, site: NodeId): void {
        if (this.exclusive === null) this.exclusive = new IdList<Node>();
        this.exclusive.append(site);
    }

    exclusiveCount(): uint32 { return this.exclusive === null ? 0 : this.exclusive.count(); }

    exclusiveAt(index: uint32): NodeId {
        if (this.exclusive === null) return invalidRange("No exclusive callable supplier");
        return this.exclusive.at(index);
    }
}
