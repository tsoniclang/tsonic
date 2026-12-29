/** [lld]
 * Owns: Native homes for the selected declarations, implicit inputs and storage obligations.
 * Excludes: Inferring address, lifetime or mutation from use counts.
 */

import { design } from "../../../design.js";
import type { Binding as Name } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
import type { BindingRef } from "@core/bodies/structure";
import type { borrow, mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { Type } from "../../tree/type.js";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";

/** [lld] The physical representation chosen once for this binding. */
export class Home {
    /** [lld] Native storage type, absent for an elided name. */
    readonly type: Id<Type> | null;
    /** [lld] Field in the typed activation when storage crosses a pause. */
    readonly field: uint32 | null;
    /** [lld] This storage requires a consuming use at its projected end. */
    readonly explicitEnd: boolean;
    /** [lld] A replaceable input with explicit release lives in a caller-owned Option during consumption. */
    readonly vacant: boolean;
    /** [lld] Record only native choices. The selected binding retains its own rights. */
    constructor(type: Id<Type> | null, field: uint32 | null, explicitEnd: boolean, vacant: boolean) {
        design();
    }
}

/** [lld] Use body.binding(id) for named and generated homes, preserving the owner stamp. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Use body.bindings in position order. Choose scalar, Rust reference, stable cell, separate initialized parts or frame field. Honor requiresBacking and the six storage.list demands. A null list never permits specialization. */
export function homes(
    tree: mut<Tree>,
    program: Program,
    layout: Layout,
    body: SelectedBody,
    environment: Id<Name> | null,
): List<Home> {
    design();
}

/** [lld] Supply each binding with an explicit physical end once. Automatic native destruction suffices only with the required visibility, support and timing. */
export function retained(body: SelectedBody, storage: List<Home>): List<BindingRef> {
    design();
}
