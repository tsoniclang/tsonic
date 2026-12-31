import type { Releasing } from "@program/targets/releasing";
import type { origins } from "@platform/core";
/** [lld]
 * Build the target physical release plan once before refinement. Separate a layout when its closed end is active. The same plan drives all later calls and cleanup. Unnamed, saved direct reads use the uniform parameter convention.
 * Keep synchronous static requirements on selected variable receivers. Separate unrepresentable calls before propagating splits. Collect bounds from the final groups only.
 * Use the selected union family for a tagged layout only when its arm types have one complete type argument list. Separate unrepresentable lifetime, owner, release and cleanup forms. Resolve the anchor by the selected arm correspondence.
 * Recurse through one optional payload independently on both sides. Admit loans in fixed fields. Refine for a borrowed parameter field, unsupported open shape, opaque call ABI or a result using a different representation. Direct read formals use &K across applications.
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
import type { TypeId, TypeRow, Variable } from "@types/rows/type-rows";
import type { FieldNames } from "./class.js";
import type { Boxes } from "./box.js";

import type { Bounds } from "./bounds.js";

export class Families {
    readonly releasing: origins<Releasing, selection>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    readonly boxes: Boxes;
    /** [lld] Compute the representation once. Keep the exposed prefix concrete. Request propagation of target splits from shared. */
    constructor(program: Program, selection: Selection, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        design();
    }
    /** [lld] Select an open nominal arm carrying all the enum’s variables in binder order, or its corresponding closed arm. */
    anchor(program: Program, type: TypeId): TypeId | null {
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
    /** [lld] Compare original argument positions across the final group. Owner positions precede method positions. */
    varying(id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] Identify a retained variable using its declaration and position. A fixed argument has no Rust binder. */
    binder(program: Program, id: InstanceId, shape: Variable): uint32 | null {
        design();
    }
    generic(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
