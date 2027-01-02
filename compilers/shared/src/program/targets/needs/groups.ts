import { Error } from "../../../platform/core.js";
import type { BodyId, ExternalId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, borrow, mut, owned, uint32 } from "../../../platform/core.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { Selection } from "../publication/select.js";
import type { Language } from "./carry.js";
import type { Need, NeedId, Separate } from "./need.js";

export class Division implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly rule: Separate;
    constructor(need: NeedId, rule: Separate) {
        this.need = need;
        this.rule = rule;
    }
}

export class Separated {
    readonly id: NeedId;
    readonly need: borrow<Need, need>;
    readonly rule: Separate;
    constructor(id: NeedId, need: Need, rule: Separate) {
        this.id = id;
        this.need = need;
        this.rule = rule;
    }
}

export class Groups {
    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        throw new Error("Unfinished groups checkpoint");
    }
    divide(
        this: mut<Groups>,
        program: Program,
        selected: Selection,
        separated: Separated,
        language: Language,
    ): boolean {
        throw new Error("Unfinished groups checkpoint");
    }
    bodies(own: DeclarationId): uint32 {
        throw new Error("Unfinished groups checkpoint");
    }
    body(id: BodyId): BodyId {
        throw new Error("Unfinished groups checkpoint");
    }
    type(type: TypeId): TypeId {
        throw new Error("Unfinished groups checkpoint");
    }
    external(id: ExternalId): ExternalId | null {
        throw new Error("Unfinished groups checkpoint");
    }
    members(id: BodyId): List<BodyId> {
        throw new Error("Unfinished groups checkpoint");
    }
    division(id: BodyId): Division | null {
        throw new Error("Unfinished groups checkpoint");
    }
    count(): uint32 {
        throw new Error("Unfinished groups checkpoint");
    }
}
