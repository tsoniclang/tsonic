/** [lld]
 * The loans for change inside a type, each with an origin parameter of its own. Two of them in one value can then
 * change in one call, and Mojo keeps checking both. Read the positions from TypeContents in field order.
 * Descend only through union members and forms that take native arguments. A primitive contributes no arguments.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId } from "@types/rows/type-rows";

export class Changes {
    /** [lld]
     * Ignore records without published fields. A loan belongs to the struct that declares it. Walk the declared type of each field beside its closed type:
     * a mutable loan is one position, a parameter of the class is none, and a class inside adds its own positions
     * and then those of its arguments. Ordinary fields occupy disjoint intervals. Each alternative of a union starts at the same position and the widest arm sets the width. So `Map<K, V>` has the same positions for every V, and a field
     * `Map<string, Resolver>` has those of Resolver. A field of the same strong component adds none, because it
     * takes the origins of the whole. An interface or a function value is one erased position.
     */
    constructor(program: Program, selection: Selection, source: Definitions) {
        design();
    }
    /** [lld] The origin parameters for change in the header of its struct. */
    count(type: TypeId): uint32 {
        design();
    }
    /** [lld] Field name with the suffix `_origin`, the path of names where a field holds several. Unique in the struct. */
    name(type: TypeId, position: uint32): string {
        design();
    }
    /** [lld] Whether a field supplies the named position, including the positions of its recursive component. */
    supplies(type: TypeId, field: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] Whether another field of the same object contributes to this recursive position. Exclusive arms never coexist. */
    overlaps(type: TypeId, field: uint32, position: uint32): boolean {
        design();
    }

    /** [lld] A tagged union needs single-payload initialization if at least two arms supply a mutable origin. */
    separate(type: TypeId): boolean {
        design();
    }

    /** [lld] Match the first result step of a constructor loan to its declared field in this type. */
    field(type: TypeId, step: uint32): uint32 | null {
        design();
    }
    /** [lld] The position in the outer type of a position in the type of one of its fields. */
    inField(type: TypeId, field: uint32, position: uint32): uint32 {
        design();
    }
    /** [lld]
     * Only an interface or a function value hides what it holds. A frame that outlives the call has its own rule in
     * selection/frames.ts. No type is erased because of its number of loans.
     */
    erased(type: TypeId): boolean {
        design();
    }
}
