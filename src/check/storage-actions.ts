import { libraryKind, scalarDomain, type Kind, convertIntegerModulo, convertPreserve, type ConversionRule } from "../types/domains.js";
import { libraryFin, libraryFixedArray, type NumericDomain } from "../names/standard.js";
import { actArrayName, actArrayTarget, type ActionKind } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import { PairIndex } from "../base/pair-index.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { ResultMode } from "../types/origins.js";
import { type ConstantValue, publishedConstant } from "../types/value.js";
import type { Place } from "./places.js";
import { type PassingMode } from "../types/type-rows.js";
import { type CoreDeclaration, type CoreId } from "../names/core.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { type ArithmeticPolicy, modeExact, modeWrapping, modeChecked, modeIEEE } from "../types/operators.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";

export class StaticRead {
    readonly variable: TypeId;

    constructor(variable: TypeId) {
        this.variable = variable;
    }
}

export class ComptimeTarget implements ImplicitlyCopyable {
    readonly operation: CoreId;
    readonly type: TypeId;

    constructor(operation: CoreDeclaration, type: TypeId) {
        if (!operation.isComptimeOperation()) throw new Error("Invalid ComptimeOperation identity");
        this.operation = operation.id;
        this.type = type;
    }
}

export class Comptime {
    readonly target: ComptimeTarget;
    private contexts: PairIndex;
    private values: List<ConstantValue>;

    constructor(target: ComptimeTarget) {
        this.contexts = new PairIndex();
        this.values = createList<ConstantValue>();
        this.target = target;
    }

    resolvedCount(): uint32 { return rowCount(this.values); }

    ready(ordinal: uint32): ConstantValue | null {
        const slot = this.contexts.lookup(ordinal, 0);
        return slot === null ? null : rowAt(this.values, slot);
    }

    resolve(this: mut<Comptime>, ordinal: uint32, value: ConstantValue): void {
        if (this.contexts.insert(ordinal, 0, rowCount(this.values)) !== null) throw new Error("Repeated static evaluation");
        appendRow(this.values, publishedConstant(value));
    }
}

export class ModuleConstant {
    readonly value: ConstantValue;

    constructor(value: ConstantValue) {
        this.value = publishedConstant(value);
    }
}

export class ConstantRead {
    readonly declaration: DeclarationId;
    readonly definition: NodeId;
    owned: boolean;

    constructor(declaration: DeclarationId, definition: NodeId, owned: boolean) {
        this.declaration = declaration;
        this.definition = definition;
        this.owned = owned;
    }
}

export class Closure {
    captures: CapturePlan | null;
    readonly moving: boolean;

    constructor(moving: boolean) {
        this.captures = null;
        this.moving = moving;
    }
}

export class ArrowInput {
    readonly local: NodeId;
    readonly parameter: uint32;
    readonly access: PassingMode;

    constructor(local: NodeId, parameter: uint32, access: PassingMode) {
        this.local = local;
        this.parameter = parameter;
        this.access = access;
    }
}

export class LocalAction {
    readonly local: NodeId;
    readonly storage: TypeId;

    readonly access: ResultMode;

    constructor(local: NodeId, storage: TypeId, access: ResultMode) {
        this.access = access;
        this.storage = storage;
        this.local = local;
    }
}

export class IndexSelection {
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly bounded: boolean;
    index: uint32 | null;

    constructor(storage: TypeId, place: Place | null, index: uint32 | null, bounded: boolean) {
        if (bounded && index !== null) throw new Error("Fin cannot supply an exact ordinal");
        this.bounded = bounded;
        this.storage = storage;
        this.place = place;
        this.index = index;
    }

    dynamic(): boolean { return !this.bounded && this.index === null; }
}

export class FieldSelection {
    readonly field: DeclarationId;
    readonly storage: TypeId;
    readonly place: Place | null;

    readonly installation: ResultMode;

    constructor(field: DeclarationId, storage: TypeId, place: Place | null, installation: ResultMode) {
        this.installation = installation;
        this.field = field;
        this.storage = storage;
        this.place = place;
    }
}

export class FieldAction {
    readonly field: DeclarationId;

    constructor(field: DeclarationId) {
        this.field = field;
    }
}

export class Initializer implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly signature: TypeId;

    constructor(declaration: DeclarationId, signature: TypeId) {
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class ResourceBuild implements ImplicitlyCopyable {
    readonly resource: CoreId;
    readonly resourceKind: Kind;
    readonly signature: TypeId;

    constructor(resource: CoreDeclaration, signature: TypeId) {
        this.resource = resource.id;
        this.resourceKind = libraryKind(resource);
        this.signature = signature;
    }
}

export class ResourceOperation implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 4) throw new Error("Unknown resource operation");
        this.code = code;
    }

    same(other: ResourceOperation): boolean { return this.code === other.code; }
}

export const resourceWeaken = new ResourceOperation(0);
export const resourceUpgrade = new ResourceOperation(1);
export const resourceLock = new ResourceOperation(2);
export const resourceLoad = new ResourceOperation(3);
export const resourceStore = new ResourceOperation(4);

export class ResourceTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly base: NodeId;
    readonly operation: ResourceOperation;

    constructor(type: TypeId, base: NodeId, operation: ResourceOperation) {
        this.type = type;
        this.base = base;
        this.operation = operation;
    }
}

export class ResourceCall {
    readonly target: ResourceTarget;

    constructor(target: ResourceTarget) {
        this.target = target;
    }
}

export class PayloadSelection implements ImplicitlyCopyable {
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly guard: NodeId | null;

    constructor(storage: TypeId, place: Place | null, guard: NodeId | null) {
        this.storage = storage;
        this.place = place;
        this.guard = guard;
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly collection: CoreId;
    readonly requiredExtent: uint32 | null;

    constructor(collection: CoreDeclaration, requiredExtent: uint32 | null) {
        if (!collection.isCollection() || !collection.denotes(libraryFixedArray)) throw new Error("Expected fixed array");
        this.collection = collection.id;
        this.requiredExtent = requiredExtent;
    }
}

export class CollectionHead implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly collection: CoreId;

    constructor(kind: ActionKind, type: TypeId, collection: CoreDeclaration) {
        this.kind = kind;
        this.type = type;
        const array = kind.same(actArrayName) || kind.same(actArrayTarget);
        if (!collection.isCollection() || !collection.denotes(array ? libraryFixedArray : libraryFin)) throw new Error("Wrong collection");
        this.collection = collection.id;
    }
}

export class FinFrom {
    readonly type: TypeId;
    readonly target: CollectionHead;

    constructor(type: TypeId, target: CollectionHead) {
        this.type = type;
        this.target = target;
    }
}

export class MoveTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(type: TypeId, operation: CoreDeclaration) {
        this.type = type;
        if (!operation.isMoveOperation()) throw new Error("Invalid MoveOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitMove {
    readonly target: MoveTarget;
    readonly live: boolean;

    constructor(target: MoveTarget, live: boolean) {
        this.live = live;
        this.target = target;
    }
}

export class MoveClosure {
    readonly target: MoveTarget;

    constructor(target: MoveTarget) {
        this.target = target;
    }
}

export class CopyTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(signature: TypeId, operation: CoreDeclaration) {
        this.type = signature;
        if (!operation.isCopyOperation()) throw new Error("Invalid CopyOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitCopy {
    readonly target: CopyTarget;

    constructor(target: CopyTarget) {
        this.target = target;
    }
}

export class ConversionTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly scalar: CoreId;
    readonly domain: NumericDomain;
    readonly rule: ConversionRule;

    constructor(signature: TypeId, scalar: CoreDeclaration, rule: ConversionRule) {
        this.rule = rule;
        this.type = signature;
        this.scalar = scalar.id;
        this.domain = scalarDomain(scalar);
    }
}

export class Conversion {
    readonly target: ConversionTarget;
    readonly policy: ArithmeticPolicy;

    constructor(target: ConversionTarget, checked: boolean) {
        this.target = target;
        this.policy = target.rule.same(convertIntegerModulo) ? (checked ? modeChecked : modeWrapping)
            : target.rule.same(convertPreserve) ? modeExact : modeIEEE;
    }
}

export class UnsafeAction implements ImplicitlyCopyable {
    readonly operation: CoreId;

    constructor(operation: CoreDeclaration) {
        if (!operation.isUnsafeOperation()) throw new Error("Invalid UnsafeOperation identity");
        this.operation = operation.id;
    }
}
