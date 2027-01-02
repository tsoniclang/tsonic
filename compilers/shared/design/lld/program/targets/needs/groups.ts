/** [lld]
 * Start with one output group per definition, including all its verified choice alternatives.
 * An arrow is identified by its path and the group of the body around it.
 * Divide only for an approved Separate answer. Compare at every site of the need,
 * in the order of the source:
 *   Call: the written body or native link that is selected, with its suppliers;
 *   Operate: the closed operation: the kind of number, the rounding and the check;
 *   Copy: whether the value is copied as it is or by a body, and by which;
 *   End: no work, work or work that can fail, and the body that ends it;
 *   Lend: whether the loan is stored, and whether it goes to an interface;
 *   Constant: the value, or the type whose identity is read;
 *   Shape: the number from Language.form;
 *   Choice: the answer only under an approved rule. A proof alone never divides a group.
 * A site that one of the two applications does not reach separates nothing. Only the sites that both
 * reach are compared. So three applications can agree in pairs and still not all agree: put an application
 * into the first group in program order whose values, collected over its members, agree at every site.
 * The first member in the order of the program names the group. No preference among members exists,
 * because the written body belongs to none of them.
 * A class has one group. A record or union can divide at a Shape where two alternatives become one.
 * Requirements owns the groups and divides them while it works. Afterwards compare each member with the
 * joined proof of its own alternative through coverage.ts. An uncovered property stops the compiler with the definition,
 * both applications and the site.
 */
import { design } from "../../../design.js";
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

/** [lld] Why a group is not the first of its definition: the first need in order that divides it. */
export class Division implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly rule: Separate;
    constructor(need: NeedId, rule: Separate) {
        design();
    }
}

export class Separated {
    readonly id: NeedId;
    readonly need: borrow<Need, need>;
    readonly rule: Separate;
    constructor(id: NeedId, need: Need, rule: Separate) {
        design();
    }
}

export class Groups {
    constructor(program: Program, selected: Selection, links: owned<ExternalForms | null>) {
        design();
    }
    /** [lld] True if a group of the definition divided. Then its callers are asked again. */
    divide(
        this: mut<Groups>,
        program: Program,
        selected: Selection,
        separated: Separated,
        language: Language,
    ): boolean {
        design();
    }
    /** [lld] The number of bodies among which an open argument chooses at a call of this definition. */
    bodies(own: DeclarationId): uint32 {
        design();
    }
    /** [lld] The name of the group of a function, method or arrow. */
    body(id: BodyId): BodyId {
        design();
    }
    type(type: TypeId): TypeId {
        design();
    }
    external(id: ExternalId): ExternalId | null {
        design();
    }
    members(id: BodyId): List<BodyId> {
        design();
    }
    division(id: BodyId): Division | null {
        design();
    }
    count(): uint32 {
        design();
    }
}
