/** [lld]
 * Selected structural ends that must lose an owned task. Construct one index
 * per closed selection. Exclude optional payloads, collections and custom ends.
 */
import { design } from "../../../design.js";
import type { Id } from "../../../base/identity/id.js";
import type { Field } from "../../../core/storage/layout.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";

/** [lld] Index mandatory task fields once per selection. */
export class TaskFields {
    /** [lld] Propagate a mandatory task field through mandatory owned fields only. */
    constructor(program: Program, selected: Facts) {
        design();
    }

    /** [lld] Return the field that owns the task, even through a nested structural end. */
    field(type: TypeId): Id<Field> | null {
        design();
    }
}
