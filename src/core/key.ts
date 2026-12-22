import type { Id } from "../base/id.js";
import type { TypeDomain, TypeId } from "../base/ids.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { DeclarationId } from "../names/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { Run } from "./run.js";

// Identities that bodies refer to. What they stand for is in `Program`.

// A closed function, method, constructor or operator.
export class InstanceKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: Run<TypeDomain>;

    constructor(declaration: DeclarationId, owner: TypeId | null, actuals: Run<TypeDomain>) {
        this.declaration = declaration;
        this.owner = owner;
        this.actuals = actuals;
    }
}

// The body of an arrow, once for each instance that contains it.
export class ClosureKey implements ImplicitlyCopyable {
    readonly definition: NodeId;

    constructor(definition: NodeId) { this.definition = definition; }
}

// A class that is seen through an interface.
export class DeliveryKey implements ImplicitlyCopyable {
    readonly concrete: TypeId;
    readonly seen: TypeId;

    constructor(concrete: TypeId, seen: TypeId) {
        this.concrete = concrete;
        this.seen = seen;
    }
}

export class ExternalKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) { this.declaration = declaration; }
}

export class ModuleConstantKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) { this.declaration = declaration; }
}

export type InstanceId = Id<InstanceKey>;
export type ClosureId = Id<ClosureKey>;
export type DeliveryId = Id<DeliveryKey>;
export type ExternalId = Id<ExternalKey>;
export type ModuleConstantId = Id<ModuleConstantKey>;
