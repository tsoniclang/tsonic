/** [lld]
 * Owns: The fields that have left their holder in the open native blocks.
 * Excludes: Choosing the event that separates a field
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import type { IdList } from "@base/identity/list";
import type { Statement } from "../../tree/statement.js";
import type { Binding } from "../../tree/binding.js";

/** [lld] Rows of holder, field and native name. The innermost row of a field decides. */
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

    /** [lld] Record the native block of a guarded holder declaration. */
    storage(this: mut<SeparatedFields>, holder: Id<Binding>): void {
        design();
    }

    /** [lld] Whether the guarded holder was declared in a surrounding block. */
    enclosing(holder: Id<Binding>): boolean {
        design();
    }

    /** [lld] Whether a visible field can be supplied by a sibling through reserved storage. */
    shared(root: uint32): boolean {
        design();
    }

    /** [lld] A field of an enclosing guarded holder has one slot across arms and installations. */
    reserved(root: uint32, field: uint32): Id<Binding> | null {
        design();
    }

    /** [lld] Reserve an empty slot beside an enclosing holder. Return false for a local declaration. */
    reserve(
        this: mut<SeparatedFields>,
        root: uint32,
        field: uint32,
        name: Id<Binding>,
        holder: Id<Binding>,
        declaration: Id<Statement>,
    ): boolean {
        design();
    }

    /** [lld] Append the reserved empty slots immediately after this holder in its native block. */
    declarations(holder: Id<Binding>, block: mut<IdList<Statement>>): void {
        design();
    }

    /** [lld] Leave the incoming names visible to every sibling until the native choice completes. */
    divide(this: mut<SeparatedFields>): void {
        design();
    }

    /** [lld] Publish surviving names of enclosing guarded holders together at the join. */
    join(this: mut<SeparatedFields>): void {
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
