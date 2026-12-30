/** [lld]
 * Owns: Native homes for the selected declarations, implicit inputs and storage obligations.
 * Excludes: Inferring address, lifetime or mutation from use counts.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { BindingRef } from "@core/bodies/structure";
import type { borrow, mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { Type } from "../../tree/type.js";
import type { Link } from "./link.js";

/** [lld] The physical representation chosen once for this binding. */
export class Home {
    /** [lld] Native storage type, absent for an elided name. */
    readonly type: Id<Type> | null;
    /** [lld] Field in the typed activation when storage crosses a pause. */
    readonly field: uint32 | null;
    /** [lld] Keep only an empty slot with an end, a loan or storage without a native zero. Suspended plain scalars use ordinary fields. */
    readonly guarded: boolean;
    /** [lld] This storage requires a consuming use at its projected end. */
    readonly explicitEnd: boolean;
    /** [lld] Record only native choices. The selected binding retains its own rights. */
    constructor(type: Id<Type> | null, field: uint32 | null, explicitEnd: boolean, guarded: boolean) {
        design();
    }
}

/** [lld] Use body.binding(id) for named and generated homes, preserving the owner stamp. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Use body.bindings in position order. Choose scalar, origin-qualified reference, stable cell, separate initialized parts or frame field. Preserve backing for storage.requiresBacking, escape and address demand. Permit list specialization only from storage.list. Use facts.contents.hasRestrictedField and hasExplicitHook for owned contents. A suspended native routine enters step through its activation. Its unchanged register inputs and scalar captures travel by value from the wrapper even when consumed before the first pause. Do not carry a mutable loan, a box or an owner with an end as a register. Retained homes still follow Storage.suspended. Use frameField for both the maker boundary and a pause. Entry fields are requested by an actual step access, an explicit end or an installation, never by naming a parameter of the maker. A borrowed capture arrives in its final held representation. Give it a populated field in the maker without an empty container. */
export function homes(link: mut<Link>, body: SelectedBody): List<Home> {
    design();
}

/** [lld] Supply each binding with an explicit physical end once. Automatic native destruction suffices only with the required visibility, support and timing. */
export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    design();
}

/** [lld] One native type for the value, shared cell and vacancy wrapper. In an activation declaration use the corresponding Self origin parameters throughout the nested type. The maker supplies their actual arguments. */
export function storageType(link: mut<Link>, row: Binding, guarded: boolean): Id<Type> {
    design();
}
