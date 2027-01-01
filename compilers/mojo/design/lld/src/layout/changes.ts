/** [lld]
 * The loans for change inside a type, each with an origin parameter of its own. Two of them in one value can then
 * change in one call, and Mojo keeps checking both. Read the positions from TypeContents in field order.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";

export class Changes {
    /** [lld]
     * A fixed point over owned fields, because a class can contain itself: the positions of a field of the same
     * strong component are those of the whole. A parameter brings its own origins and adds none here.
     */
    constructor(program: Program, selection: Selection) {
        design();
    }
    count(type: TypeId): uint32 {
        design();
    }
    /** [lld] Field name with the suffix `_origin`, the path of names where a field holds several. Unique in the struct. */
    name(type: TypeId, position: uint32): string {
        design();
    }
    /** [lld] The position in the outer type of a position in the type of one of its fields. */
    inField(type: TypeId, field: uint32, position: uint32): uint32 {
        design();
    }
    /** [lld]
     * Only an interface word, a capture and a frame that outlives the call have an erased origin. No type is erased
     * because of its number of loans.
     */
    erased(type: TypeId): boolean {
        design();
    }
}
