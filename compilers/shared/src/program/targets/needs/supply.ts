import type { IdList } from "../../../base/identity/list.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import { Error, move, type ImplicitlyCopyable, type borrow, type owned, type uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Result, SelectedBody, Storage } from "../control/bodies.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection } from "../publication/select.js";
import type { Requirements, Supplier } from "./carry.js";
import type { NeedId, Requirement, RequirementId, Site } from "./need.js";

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

export class WrittenDefinition {
    readonly body: borrow<SelectedBody, body>;
    readonly requirements: IdList<Requirement>;
    constructor(body: SelectedBody, requirements: owned<IdList<Requirement>>) {
        this.body = body;
        this.requirements = move(requirements);
    }
    form(need: NeedId, site: Site, requirements: Requirements): Form {
        throw new Error("Unfinished supply checkpoint");
    }
    supply(need: NeedId, site: Site, requirements: Requirements): borrow<List<Supplier>, requirements> {
        throw new Error("Unfinished supply checkpoint");
    }
    check(need: NeedId, site: Site, application: InstanceId | null, requirements: Requirements): SiteCheck | null {
        throw new Error("Unfinished supply checkpoint");
    }
    storedLoan(place: Storage | Result): boolean {
        throw new Error("Unfinished supply checkpoint");
    }
    interfaceLoan(place: Storage | Result): boolean {
        throw new Error("Unfinished supply checkpoint");
    }
}

export class WrittenDefinitions {
    constructor(program: Program, selected: Selection, requirements: Requirements) {
        throw new Error("Unfinished supply checkpoint");
    }
    at(id: BodyId): borrow<WrittenDefinition, this> {
        throw new Error("Unfinished supply checkpoint");
    }
    arrow(own: InstanceId, path: uint32): borrow<WrittenDefinition | null, this> {
        throw new Error("Unfinished supply checkpoint");
    }
}
