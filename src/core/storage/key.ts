import type { Id } from "../../base/identity/id.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";

// Identities that bodies refer to. What they stand for is in `Program`.

// A selected function, method, constructor or operator.
export class InstanceKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    // The first arrow that the call gives to an `ast` parameter. Null for a function without one, and for its definition.
    readonly quotes: NodeId | null;

    constructor(declaration: DeclarationId, owner: TypeId | null, actuals: TypeRange, quotes: NodeId | null) {
        this.declaration = declaration;
        this.owner = owner;
        this.actuals = actuals;
        this.quotes = quotes;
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

// A function, method or constructor without a body, with its type arguments.
export class ExternalKey implements ImplicitlyCopyable {
    readonly application: InstanceKey;

    constructor(application: InstanceKey) { this.application = application; }
}

export class ModuleConstantKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) { this.declaration = declaration; }
}

export type InstanceId = Id<InstanceKey>;
export type ClosureId = Id<ClosureKey>;
// Something with a body in this program.
export type BodyId = InstanceId | ClosureId;
export type DeliveryId = Id<DeliveryKey>;
export type ExternalId = Id<ExternalKey>;
export type ModuleConstantId = Id<ModuleConstantKey>;
