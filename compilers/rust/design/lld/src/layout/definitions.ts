/** [lld]
 * Owns: Rust groups for selected definitions and the storage facts used to distinguish them.
 * Refine each open read result by representation. Directly transferred owned parameters need no special loan convention.
 * Compare actual Rust access conventions. Split the storage of a class independently of any closed methods. Identify open parameters absent from the chosen storage.
 * Excludes: Deciding equivalence of shared program operations or deriving a parameter from its closed value.
 */
import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { FieldNames } from "./class.js";
import type { Boxes } from "./box.js";

export class Families {
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    readonly boxes: Boxes;
    /** [lld] Compute the representation once. Keep the exposed prefix concrete. Request propagation of target splits from shared. */
    constructor(program: Program, selection: Selection, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        design();
    }
    /** [lld] Whether this binder occurs in an emitted field. */
    stored(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] A fresh field name only for applied layouts with missing parameters. */
    marker(program: Program, fields: FieldNames, type: TypeId): string | null {
        design();
    }
    bitwise(type: TypeId): boolean {
        design();
    }
    generic(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
