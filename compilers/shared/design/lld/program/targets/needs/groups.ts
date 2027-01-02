/** [lld]
 * Which applications share a body. Start with one group for each definition and each answer of its
 * choices. For an arrow the key is its path and the group of the body around it.
 * Divide a group only by a need that the target answered with Separate. Compare what differs there:
 * the value for Constant, the selected body or link for Call, the stored loan for Lend, the work and
 * failure for End, the number from Target.form for Shape, the answer for Choice.
 * When a definition divides, each open call of it has a need Call with several bodies. Ask the target
 * once and divide the caller if it answers Separate. Repeat until nothing divides.
 * The first member in the order of the program names the group. No preference among members exists,
 * because the written body belongs to none of them.
 * A class has one group. A record or union can divide at a Shape where two alternatives become one.
 * Then compare each member with the joined body site by site through Coverage. A property that no need
 * covers stops the compiler with the definition, both applications and the site.
 */
import { design } from "../../../design.js";
import type { BodyId, ExternalId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { Selection } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { NeedId, Separate } from "./need.js";

/** [lld] Why a group is not the first of its definition: the first need in order that divides it. */
export class Division implements ImplicitlyCopyable {
    readonly need: NeedId;
    readonly rule: Separate;
    constructor(need: NeedId, rule: Separate) {
        design();
    }
}

export class Groups {
    constructor(
        program: Program,
        selected: Selection,
        requirements: Requirements,
        links: owned<ExternalForms | null>,
    ) {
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
