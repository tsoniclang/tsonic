import type { EndPlan } from "./ends.js";
/** [lld]
 * Use the common family argument projection for layout, member variation, release classification and bound substitution.
 * A synthetic read of the same open result has its result convention. Declared locals, receiver and inputs are independent positions.
 * Use the common address convention for a borrowed formal, including an optional or tagged value proven to come from whole storage. Keep constructed views separate.
 * A nominal type parameter carries its internal loans in R. Keep the address convention of &R or &mut R, including when the parameter address occurs in a returned field. Preserve all address relations from the selected signature.
 * Use separate domains for layout and routine keys. Keep queued recursive payloads concrete. Use only Rust storage, ABI, physical end and proof differences to refine the shared correspondence.
 * Use one physical end plan. Refine until every generic native hook can be called on the full declaration. Each pass which changes a decision marks at least one more owner for explicit release. Propagate these duties to containing types before recomputing the affected representation. Ordinary drop needs no bound. Use a release trait where an operation is uniform and separate incompatible failure and executor conventions.
 * Supply a rank for each type and routine. Prefer the non-bitwise witness when the same body must handle either form. Keep shared splits. Unnamed, saved direct reads use the uniform parameter convention.
 * A record family uses the selected pattern by field position. Its open parameters occur in real fields. Follow block elements under the same correspondence.
 * Keep synchronous static requirements on selected variable receivers. Separate unrepresentable calls before propagating splits. Collect bounds from the final groups only.
 * Use a shared union binding for each tagged layout. Require proven open and closed substitutions. Separate unrepresentable lifetime, owner, release and cleanup forms.
 * Recurse through one optional payload independently on both sides. Admit loans in fixed fields. A nominal argument behind a reference retains its own inner loans. Refine for a borrowed view, unsupported open shape, opaque call ABI or a result using a different representation. Direct read formals use &K across applications that can supply this address. Split a string read input from a family that demands an exact address. A str slice may designate part of an owner.
 * Owns: Rust groups for selected definitions and the storage facts used to distinguish them.
 * Refine each open read result by representation. Directly transferred owned parameters need no special loan convention.
 * Compare actual Rust access conventions. Split the storage of a class independently of any closed methods. Identify open parameters absent from the chosen storage.
 * Excludes: Deciding equivalence of shared program operations or deriving a parameter from its closed value.
 */
import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId, TypeRow, Variable } from "@types/rows/type-rows";
import type { FieldNames } from "./class.js";

import type { Bounds } from "./bounds.js";

export class Families {
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    /** [lld] Seal the representation once the physical end requirements of generic hooks hold. Keep the exposed prefix concrete. Request propagation of target splits from shared. */
    constructor(program: Program, ends: mut<EndPlan>, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        design();
    }
    /** [lld] Require the end operation for an element in ordered local storage of a selected routine. */
    orderedElement(program: Program, id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] Whether the release of this explicit owner needs the actual type in this slot. Use the selected hook's receiver and retain fixed arguments through contained storage. */
    fixedRelease(program: Program, owner: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Count the parameters in declaration order for an applied nominal or union layout. */
    arity(program: Program, type: TypeId): uint32 {
        design();
    }
    /** [lld] Read the corresponding argument in a closed layout or the retained open substitution at a use. */
    argument(program: Program, type: TypeId, image: TypeId, index: uint32): TypeId {
        design();
    }
    /** [lld] Whether this binder occurs in an emitted field. */
    stored(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Does a physical end explicitly release a field which contains this binder? */
    orderedStorage(program: Program, type: TypeId, position: uint32): boolean {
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
