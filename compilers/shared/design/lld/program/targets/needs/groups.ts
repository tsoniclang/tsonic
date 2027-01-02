/** [lld] One output body per source definition and enclosing arrow path.
 * The earliest member names the group. All members keep their own evidence.
 * Use the same family table as Needs. A structural family has one open pattern. Its storage representative
 * is a closed image, preferring a demanded layout. An open type is never
 * a substitute for a closed storage layout.
 * Native links follow the target declaration and executor equivalence.
 * No language has an approved exception for a second body. */
import { design } from "../../../design.js";
import type { BodyId, InstanceId, ExternalId } from "../../../core/storage/key.js";
import type { owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { ExternalForms } from "../external-forms.js";
import type { Needs } from "./sites.js";
import type { Selection } from "../publication/select.js";

export class Groups {
    constructor(program: Program, selected: Selection, needs: Needs, links: owned<ExternalForms | null>) {
        design();
    }
    /** [lld] Narrow body(id) to a function. A method can never be represented by an arrow. */
    instance(id: InstanceId): InstanceId {
        design();
    }
    body(id: BodyId): BodyId {
        design();
    }
    /** [lld] Original structural type of a selected layout when one is known. */
    source(type: TypeId): TypeId | null {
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
    count(): uint32 {
        design();
    }
}
