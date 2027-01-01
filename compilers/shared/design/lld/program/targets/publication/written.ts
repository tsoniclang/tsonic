/** [lld]
 * Publish one form for each group with more than one member, and for each single
 * application of a routine with formals of its own or of its class. Use the
 * declared types and original sites with the proof for the joined requirements.
 * Reuse the ordinary body of a routine without formals. Preserve every closed selection.
 * Accumulate distinct applications at direct calls with different written callees.
 * A static interface call already has its requirement and supplies no alternatives.
 * Validate even an empty answer against the stamp and range of the written body.
 * Publish the shared proof with declared types. Where additional failure routes are required, expose the same proof with the representative storage types for physical layout. Keep closed selections unmodified.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { borrow, uint32 } from "../../../platform/core.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { InstanceId } from "../../../core/storage/key.js";
import type { List } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import type { SelectedBody } from "../control/bodies.js";
import type { Selection } from "./select.js";

export class Written {
    constructor(program: Program, selected: Selection, groups: Uint32Vector) {
        design();
    }

    choices(group: uint32, ref: ExpressionRef): List<InstanceId> {
        design();
    }

    /** [lld] Use closed storage types and the written routes. Reuse the original body when complete. */
    implementation(selected: Selection, group: uint32): borrow<SelectedBody, this | selected> {
        design();
    }

    body(selected: Selection, group: uint32): borrow<SelectedBody, this | selected> {
        design();
    }
}
