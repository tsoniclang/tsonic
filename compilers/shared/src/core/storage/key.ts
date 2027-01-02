import type { Quotes } from "../../types/rows/type-rows.js";
import type { Id } from "../../base/identity/id.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import { Error, type ImplicitlyCopyable } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";

// Identities that bodies refer to. What they stand for is in `Program`.

export class OverloadKey implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly site: NodeId;
    readonly member: DeclarationId;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(owner: TypeId, site: NodeId, member: DeclarationId, actuals: TypeRange, signature: TypeId) {
        this.member = member;
        this.owner = owner;
        this.site = site;
        this.actuals = actuals;
        this.signature = signature;
    }
}

// An interface member promised by a static bound, before substitution.
export class RequirementKey implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly contract: TypeId;
    readonly member: DeclarationId;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(owner: TypeId, contract: TypeId, member: DeclarationId, actuals: TypeRange, signature: TypeId) {
        this.owner = owner;
        this.contract = contract;
        this.member = member;
        this.actuals = actuals;
        this.signature = signature;
    }
}

// A selected function, method, constructor, operator or structural copy.
export class InstanceKey implements ImplicitlyCopyable {
    private readonly source: DeclarationId | null;
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    // The complete interned quotation arguments. Null for a function without one, and for its definition.
    readonly quotes: Quotes | null;

    constructor(declaration: DeclarationId | null, owner: TypeId | null, actuals: TypeRange, quotes: Quotes | null) {
        if (declaration === null && (owner === null || actuals.count !== 0 || quotes !== null)) {
            throw new Error("Invalid copy key");
        }
        this.source = declaration;
        this.owner = owner;
        this.actuals = actuals;
        this.quotes = quotes;
    }

    made(): boolean {
        return this.source === null;
    }

    declaration(): DeclarationId {
        const source = this.source;
        if (source === null) {
            throw new Error("A structural copy has no written declaration");
        }
        return source;
    }
}

// The body of an arrow, once for each instance that contains it.
export class ClosureKey implements ImplicitlyCopyable {
    readonly definition: NodeId;

    constructor(definition: NodeId) {
        this.definition = definition;
    }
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

    constructor(application: InstanceKey) {
        this.application = application;
    }
}

export class ModuleConstantKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) {
        this.declaration = declaration;
    }
}

export type InstanceId = Id<InstanceKey>;
export type ClosureId = Id<ClosureKey>;
// Something with a body in this program.
export type BodyId = InstanceId | ClosureId;
export type DeliveryId = Id<DeliveryKey>;
export type ExternalId = Id<ExternalKey>;
export type ModuleConstantId = Id<ModuleConstantKey>;
