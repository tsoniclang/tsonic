/** [lld]
 * What a writer reads for one written definition. It joins the requirements, the groups and the joined
 * bodies and decides nothing. A writer has no way from here to the closed body of one application.
 * Report a coverage gap with the definition, group and application, source path, site and property.
 * Publish the joined body of each group for the function and for each arrow that the body keeps.
 */
import { design } from "../../../design.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import type { IdList } from "../../../base/identity/list.js";
import type { BindingRef, ExpressionRef } from "../../../core/bodies/structure.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { BodyId, ExternalId, InstanceId } from "../../../core/storage/key.js";
import type { ImplicitlyCopyable, borrow, origins, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Result, SelectedBody, Storage } from "../control/bodies.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection, UnionSupply } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { Supplier } from "./answers.js";
import type { NeedId, Requirement, RequirementId, Site } from "./need.js";

/** [lld] The native form of the operation. */
export class AsWritten implements ImplicitlyCopyable {}
/** [lld] Through this requirement of the head. */
export class ByParameter implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        design();
    }
}
/** [lld] All applications of this body agree on this number, type or target. The writer prints it. */
export class Fixed implements ImplicitlyCopyable {
    readonly term: TypeId | InstanceId | ExternalId;
    constructor(term: TypeId | InstanceId | ExternalId) {
        design();
    }
}
/** [lld] Every use has one form. */
export type Form = AsWritten | ByParameter | Fixed;

export class EndEffects implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(needed: boolean, fails: boolean, executor: boolean) {
        design();
    }
}

/** [lld] Keep the source coordinates, head and end effects once per written body. */
export class WrittenHead {
    readonly number: uint32;
    readonly own: DeclarationId | null;
    readonly path: uint32;
    readonly requirements: IdList<Requirement>;
    readonly ends: Uint32Vector;
    constructor(
        number: uint32,
        own: DeclarationId | null,
        path: uint32,
        requirements: owned<IdList<Requirement>>,
        ends: owned<Uint32Vector>,
    ) {
        design();
    }
}

/** [lld] The enclosing source declaration and arrow path identify the sites of this body.
 * Use zero at the root and null for a body without a source declaration. */
export class WrittenDefinition {
    readonly own: DeclarationId | null;
    readonly path: uint32;
    readonly body: borrow<SelectedBody, body>;
    readonly requirements: borrow<IdList<Requirement>, head>;
    constructor(body: SelectedBody, head: WrittenHead, selected: Selection, table: Requirements) {
        design();
    }
    /** [lld] Join all sources at the mapped binding. A pruned binding contributes nothing. */
    union(binding: BindingRef): UnionSupply | null {
        design();
    }

    /** [lld] Join all result sources of the written body. */
    resultUnion(): UnionSupply | null {
        design();
    }

    /** [lld] Distinct narrower sources of an input in member order, receiver first when present. */
    narrowerSources(position: uint32): IdList<TypeRow> {
        design();
    }

    /** [lld] Work at this binding, including every member that can end it. */
    end(binding: BindingRef): EndEffects {
        design();
    }

    /** [lld] For a direct declared call with one output group, give its name as Fixed.
     * A bound member keeps its native operation. Never freeze a receiver from one application.
     * A constructed operation is AsWritten with its supplier at this site. Only the direct root
     * uses ByParameter. */
    form(need: NeedId, site: Site, requirements: Requirements): Form {
        design();
    }
    /** [lld] Look up this exact use. Several nested types or a call and a type can share a site.
     * Reject a need that is absent there.
     */
    supply(need: NeedId, site: Site, solutions: Requirements): borrow<List<Supplier>, solutions> {
        design();
    }
    /** [lld] Read Requirements.check for this written body. Pass null for the declared domain.
     * A null result denotes a dropped site. Use the continuation of the written event. */
    check(need: NeedId, site: Site, application: InstanceId | null, requirements: Requirements): SiteCheck | null {
        design();
    }
    /** [lld] Whether a member of this group stores the loan of this place, or hands it to an interface. */
    storedLoan(place: Storage | Result): boolean {
        design();
    }
    interfaceLoan(place: Storage | Result): boolean {
        design();
    }
}

/** [lld] Own the head and end duties once per group. A lookup borrows them and the corresponding body. */
export class WrittenDefinitions {
    constructor(program: Program, selected: Selection, requirements: Requirements) {
        design();
    }
    /** [lld] Borrow the same published body directly when a visitor retains it beyond the lifetime of a head view. */
    body(id: BodyId): borrow<SelectedBody, this> {
        design();
    }
    /** [lld] Project a binding of the written definition to the application.
     * Preserve identity checks and absence on a discarded edge. */
    binding(id: BodyId, at: BindingRef): BindingRef | null {
        design();
    }
    /** [lld] Project a checked expression of this written definition to the
     * same occurrence in an application. Reject a foreign stamp or invalid
     * position. Only an occurrence absent in this application returns null.
     * This is the existing occurrence relation, for storage only. */
    expression(id: BodyId, at: ExpressionRef): ExpressionRef | null {
        design();
    }
    at(id: BodyId): origins<WrittenDefinition, this> {
        design();
    }
    /** [lld] An arrow of a definition by its path. It exists for each arrow that the written body builds, also on a side that no application reaches. Null if a choice removed it. */
    arrow(own: InstanceId, path: uint32): origins<WrittenDefinition | null, this> {
        design();
    }
}
