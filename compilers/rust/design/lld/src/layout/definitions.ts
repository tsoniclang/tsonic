import type { BindingRef } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { EndPlan } from "./ends.js";
/** [lld]
 * Use the common family argument projection for layout, member variation, release classification and bound substitution.
 * A synthetic read of the same open result has its result convention. Declared locals, receiver and inputs are independent positions.
 * Use the common address convention for a borrowed formal, including an optional or tagged value proven to come from whole storage. Keep constructed views separate.
 * A nominal type parameter carries its internal loans in R. Keep the address convention of &R or &mut R, including when the parameter address occurs in a returned field. Preserve all address relations from the selected signature.
 * Use separate domains for layout and routine keys. Keep queued recursive work on its selected payload. Use only Rust storage, ABI, physical end and proof differences to refine the shared correspondence.
 * Use one physical end plan. Refine until every generic native hook can be called on the full declaration. Each pass which changes a decision marks at least one more owner for explicit release. Propagate these duties to containing types before recomputing the affected representation. Ordinary drop needs no bound. Use a release trait where an operation is uniform and separate incompatible failure and executor conventions.
 * Collect the end demanded at each varying position from every member of its final family. A native end may implement an infallible release alongside an explicit end. Preserve native destruction when the family never requires the explicit operation. Decide each owned field by its position in the shared layout, independently of which application supplied the layout or hook.
 * Supply a rank for each type and routine. Prefer the non-bitwise witness when the same body must handle either form. Keep shared splits. Unnamed, saved direct reads use the uniform parameter convention.
 * A record family uses the selected pattern by field position. Its open parameters occur in real fields. Follow block elements under the same correspondence.
 * Keep synchronous static requirements on selected variable receivers. Separate unrepresentable calls before propagating splits. Collect bounds from the final groups only.
 * Use a shared union binding for each tagged layout. Require proven open and closed substitutions. Only a union or structural record may take a layout key.
 * Recurse through one optional payload independently on both sides. Admit loans in fixed fields. A bare parameter behind a reference retains its own inner loans. A reference to an applied nominal type without inner loans uses the same outer lifetime and mutability and substitutes the corresponding arguments of the inner declaration. Refine for a borrowed view, unsupported open shape, opaque call ABI or a result using a different representation. Direct read formals use &K across applications that can supply this address. Split a string read input from a family that demands an exact address. A str slice may designate part of an owner. Intern that access convention at the input and keep independent parameters open.
 * Owns: Rust groups for selected definitions and the storage facts used to distinguish them.
 * Refine each open read result by representation. Directly transferred owned parameters need no special loan convention.
 * Compare actual Rust access conventions. Use the shared class representative without any Rust layout key, even for a single application. Identify open parameters absent from the chosen storage.
 * Excludes: Deciding equivalence of shared program operations or deriving a parameter from its closed value.
 * A return home with no declaration and a temporary with a hidden declaration are internal uses of an open parameter.
 * Only written positions correspond between bodies. Retain the parameters of a supported structural pattern used within a generic declaration even with one closed use. A destructor on one exact receiver requires explicit release if it cannot apply to the entire declaration.
 * Separate the receiver of a release from the representative of its layout. One layout can need
 * different traits, executor arguments or retained hooks. A native destructor covers the full layout.
 * A containing class can carry an opaque native-dependent field. A method independent of that field stays open.
 * A record with corresponding fields keeps one declaration across end effects and queues. Prefer the ordinary end of the same effect to cover a recursive record. A queue step uses the closed record arguments.
 * Omit a separate method binder when the receiver already binds that parameter by declaration.
 * Distinguish a retained body's executor input before solving dependent method choices.
 * A record end calling a parameter's cleanup stays generic in that parameter even if
 * only one selected application demands this operation. Keep recursive steps tied to their queue.
 * Record storage requires a consuming operation only for parameters appearing in owned fields. Direct addresses contribute no obligation.
 * Group every all-read record by its shared declaration even when the selected read operations, address counts or exposure differ.
 * Ask the shared Subject for parameter positions, receiver aliases and the names occurring inside nominal type arguments.
 * Index ordinary ends first. A step can reuse an ordinary end on the same layout, hook and effect. It never makes another step generic over a queue with concrete jobs. Use concrete arguments in an implementation tied to a queue.
 * Combine the selected access convention with the sequence of native arguments required by the body and its callees. A plain use of a number as storage does not select an arithmetic operation.
 * A varying record position with no explicit end over all applications of the layout is free
 * even if only one application selected this end. No body or predicate reads its type.
 * Reuse the native requirements for every end refinement and for the final predicate table. A type-selected operation leaves its reader generic.
 * Compare only members of the same retained layout under its representative template. A closed singleton has no argument image requirement.
 */
import { design } from "../../design.js";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { FieldNames } from "./class.js";

import type { Bounds } from "./bounds.js";

export class Families {
    readonly ends: borrow<EndPlan, ends>;
    readonly bounds: Bounds;
    readonly source: borrow<Definitions, source>;
    readonly groups: Representatives;
    /** [lld] Seal the representation once the physical end requirements of generic hooks hold. An infallible hook without an executor has the same storage whether invoked by Drop or by a consuming end. Group it by the selected hook. If any member requires consumption, require it for every receiver of that layout and propagate to owners before refining again. Preserve public paths and use actual arguments for exposed applications. Request propagation of target splits from shared. */
    constructor(program: Program, ends: mut<EndPlan>, source: Definitions, types: IdList<TypeRow>, exposed: uint32) {
        design();
    }
    /** [lld] Check the declared storage of a receiver argument and its independent uses at selected end and call sites from shared. The marker itself has no end. */
    usesOwnerArgument(program: Program, id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] A selected owned binding may end on the native stack only when every corresponding binding of its routine family permits that end. Use the same decision for an explicit end of the binding. */
    nativeBinding(body: SelectedBody, ref: BindingRef): boolean {
        design();
    }
    /** [lld] Use native destruction for this field only if the selected field drops natively in every member of the layout. */
    /** [lld] The type that supplies the end body for this operation and retained receiver. */
    releaseOwner(owner: TypeId): TypeId {
        design();
    }

    nativeField(owner: TypeId, position: uint32, field: TypeId): boolean {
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
    /** [lld] Count declared arguments followed by native storage applications in field order. Reuse one slot for repeated occurrences of the same declared application. */
    width(program: Program, type: TypeId): uint32 {
        design();
    }

    /** [lld] Identify an applied storage type that Rust cannot name in terms of the class binders, including a native atomic word or a type function application. */
    fieldSlot(type: TypeId, field: uint32): uint32 | null {
        design();
    }

    /** [lld] Return a closed argument at a struct use. Additional slots carry a native field type. */
    storageArgument(program: Program, type: TypeId, index: uint32): TypeId {
        design();
    }

    /** [lld] Whether this binder occurs in an emitted field. */
    stored(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Require the field's own consuming operation on a nested generic class outside the owner's recursive component. */
    nestedEnd(program: Program, owner: TypeId, position: uint32): boolean {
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
    /** [lld] For a varying parameter, use Clone if any selected member of this routine group needs a non-bitwise copy. */
    needsClone(id: InstanceId, position: uint32): boolean {
        design();
    }
    /** [lld] Identify a retained variable using its declaration and position. A fixed argument has no Rust binder. */
    binder(program: Program, id: InstanceId, open: TypeId): uint32 | null {
        design();
    }
    generic(id: InstanceId): boolean {
        design();
    }
    applied(type: TypeId): boolean {
        design();
    }
}
