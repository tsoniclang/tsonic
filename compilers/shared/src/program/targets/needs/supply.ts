import type { ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { RequirementId } from "./need.js";

export class AsWritten implements ImplicitlyCopyable {}
export class ByParameter implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        this.requirement = requirement;
    }
}
export class Fixed implements ImplicitlyCopyable {
    readonly term: TypeId | InstanceId | ExternalId;
    constructor(term: TypeId | InstanceId | ExternalId) {
        this.term = term;
    }
}
export class Select implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        this.requirement = requirement;
    }
}
export type Form = AsWritten | ByParameter | Fixed | Select;
