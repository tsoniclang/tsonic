/** [lld] One computed value per written expression, including an expression in an arrow.
 * Read the parameters from the ordered needs of the verified operand. The evaluation and its callers use the same dependencies.
 * Keep one row per selected member of the written form, including exclusions. Read
 * the member through the same occurrence and phase correspondence as every other use.
 * Every reached result is a typed closed constant. Check the complete value, including
 * aggregate children, for equality under the same argument tuple. An empty tuple
 * therefore determines one value. An omitted use cannot supply an answer.
 */
import { design } from "../../../design.js";
import type { IdList } from "../../../base/identity/list.js";
import type { BodyId } from "../../../core/storage/key.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import type { List } from "../../../platform/list.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { Site } from "./need.js";
import type { Program } from "../../rows/program.js";
import type { Selection } from "../publication/select.js";
import type { Needs } from "./sites.js";
import type { Uses } from "./uses.js";
import type { Computed } from "../control/events.js";

export class ExcludedValue implements ImplicitlyCopyable {
    readonly site: Site;
    constructor(site: Site) {
        design();
    }
}

export class Evaluated {
    readonly application: BodyId;
    readonly actuals: IdList<TypeRow>;
    readonly result: ConstantId | ExcludedValue;

    constructor(application: BodyId, actuals: owned<IdList<TypeRow>>, result: ConstantId | ExcludedValue) {
        design();
    }
}

export class Evaluation {
    readonly value: Computed;
    readonly parameters: IdList<TypeRow>;
    readonly rows: List<Evaluated>;

    constructor(value: Computed, parameters: owned<IdList<TypeRow>>, rows: owned<List<Evaluated>>) {
        design();
    }
}

export class Evaluations {
    constructor(program: Program, selected: Selection, needs: Needs, uses: Uses) {
        design();
    }
    /** [lld] Enumerate the same entries in written form and expression order for targets that declare associated items. */
    count(): uint32 {
        design();
    }
    entry(index: uint32): borrow<Evaluation, this> {
        design();
    }
    /** [lld] Return the entry number of the exact occurrence and verify the result type as in at. */
    position(value: Computed): uint32 {
        design();
    }
    at(value: Computed): borrow<Evaluation, this> {
        design();
    }
}
