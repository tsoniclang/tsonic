/** [lld]
 * Owns: The fields that have left their holder in the open native blocks.
 * Excludes: Choosing the event that separates a field
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import type { Binding } from "../../tree/binding.js";

/** [lld] Rows of holder, field, native name and event. The innermost row of a field decides. */
export class SeparatedFields {
    constructor() {
        design();
    }

    /** [lld] Called by Frame.begin and Frame.end. A name does not outlive its native block. */
    open(this: mut<SeparatedFields>): void {
        design();
    }
    close(this: mut<SeparatedFields>): void {
        design();
    }

    /** [lld] Record the name that expressions/separate has just declared. */
    add(this: mut<SeparatedFields>, root: uint32, field: uint32, name: Id<Binding>): void {
        design();
    }

    /** [lld] After a store of the whole holder every field stands in it again. */
    hide(this: mut<SeparatedFields>, root: uint32): void {
        design();
    }

    /** [lld] The name of the field, or null while the field stands in its holder. */
    find(root: uint32, field: uint32): Id<Binding> | null {
        design();
    }

    /** [lld] Whether a field of this holder has a name of its own. */
    any(root: uint32): boolean {
        design();
    }
}
