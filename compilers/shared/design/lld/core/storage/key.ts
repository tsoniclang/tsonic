/** [lld]
 * Owns: `InstanceKey`, `ClosureKey`, `DeliveryKey`, `ExternalKey`, `ModuleConstantKey`: what a body refers to outside
 *   itself
 * Excludes: what they stand for, which is in `Program`
 */

import type { Quotes } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { TypeId, TypeRange } from "../../types/rows/type-rows.js";
import { type ImplicitlyCopyable } from "../../platform/core.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";

/** [lld] The lexical scalar call and its open signature identify the checked
 * overload family. The checked member supplies the common receiver mode only.
 * The ordered parameters select its winner. The first
 * independent parameter is the subject, and the signature carries the rest. */
export class OverloadKey implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly site: NodeId;
    readonly member: DeclarationId;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(owner: TypeId, site: NodeId, member: DeclarationId, actuals: TypeRange, signature: TypeId) {
        design();
    }
}

/** [lld] Retain the typed interface constraint before choosing a concrete witness. */
export class RequirementKey implements ImplicitlyCopyable {
    readonly owner: TypeId;
    readonly contract: TypeId;
    readonly member: DeclarationId;
    readonly actuals: TypeRange;
    readonly signature: TypeId;

    constructor(owner: TypeId, contract: TypeId, member: DeclarationId, actuals: TypeRange, signature: TypeId) {
        design();
    }
}

export class InstanceKey implements ImplicitlyCopyable {
    readonly owner: TypeId | null;
    readonly actuals: TypeRange;
    readonly quotes: Quotes | null;

    constructor(declaration: DeclarationId | null, owner: TypeId | null, actuals: TypeRange, quotes: Quotes | null) {
        design();
    }

    made(): boolean {
        design();
    }

    declaration(): DeclarationId {
        design();
    }
}

export class ClosureKey implements ImplicitlyCopyable {
    readonly definition: NodeId;

    constructor(definition: NodeId) {
        design();
    }
}

export class DeliveryKey implements ImplicitlyCopyable {
    readonly concrete: TypeId;
    readonly seen: TypeId;

    constructor(concrete: TypeId, seen: TypeId) {
        design();
    }
}

export class ExternalKey implements ImplicitlyCopyable {
    readonly application: InstanceKey;

    constructor(application: InstanceKey) {
        design();
    }
}

export class ModuleConstantKey implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) {
        design();
    }
}

export type InstanceId = Id<InstanceKey>;
export type ClosureId = Id<ClosureKey>;
export type BodyId = InstanceId | ClosureId;
export type DeliveryId = Id<DeliveryKey>;
export type ExternalId = Id<ExternalKey>;
export type ModuleConstantId = Id<ModuleConstantKey>;
