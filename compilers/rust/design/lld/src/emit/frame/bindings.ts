import type { Suggestion } from "@program/targets/selection/suggestions";
import { type PassingMode, readPassing } from "@types/rows/type-rows";
/** [lld]
 * Determine explicit storage for an owned binding from its family end plan, including mixed ends.
 * Assign generated names after reserving called functions in the same module. Preserve authored shadows.
 * For a proved optional projection remember the local and the number of uses through the tested occurrence plus its one projection, including takes and cleanup. Only a stable last use can shadow the local. Otherwise choose a distinct name for the present payload.
 * Style the selected noun of a generated local in the same way in reservation and resolution. A noun may itself be an authored identifier.
 * Mark direct open read inputs as references even for a scalar representative.
 * A non-conditional owned input with a carried lifetime and Binding.mutable needs a local lifetime at its home.
 * A small read passed by value has a value home. Do not mark it as a native reference.
 * Owns: Native homes for the selected declarations, implicit inputs and storage obligations.
 * Assign names to read synthetic bindings before reserving a spelling for an unreferenced staging slot. A removed hold takes no name.
 * Preserve ordered candidates for a synthetic projection until assigning the surviving locals.
 * Excludes: Inferring address, lifetime or mutation from use counts.
 */

import { design } from "../../../design.js";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import { type List } from "@platform/list";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { Binding as Name } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import type { Expression } from "../../tree/expression.js";
import type { RustNames } from "../../selection/names.js";
import type { Source } from "./source.js";
import type { Tree } from "../../tree/tree.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";

/** [lld] Index generated bindings by the expression reference supplied by the selected body. The index is private to one emitted function. */
export class Origins {
    /** [lld] Start without temporary homes. */
    constructor() {
        design();
    }
    /** [lld] Record the selected identity when a fresh native binding is allocated. */
    add(this: mut<Origins>, id: Id<Name>, origin: ExpressionRef): void {
        design();
    }
    /** [lld] Attach shared projection candidates to a native storage identity. */
    suggest(this: mut<Origins>, id: Id<Name>, names: Suggestion): void {
        design();
    }
    /** [lld] Record a named optional when a pattern binds its present value. */
    narrow(this: mut<Origins>, id: Id<Name>, subject: Id<Name>, reads: uint32): void {
        design();
    }
    /** [lld] Return an unambiguous local spelling for that pattern, or leave the choice to ordinary suggestions. */
    narrowed(tree: Tree, names: mut<RustNames>, at: uint32): string | null {
        design();
    }
    /** [lld] Get projection candidates for the given binding. */
    suggested(at: uint32): Suggestion | null {
        design();
    }
    /** [lld] Return the supplied identity, or null for a home without a selected expression. */
    get(at: uint32): ExpressionRef | null {
        design();
    }
}

/** [lld] Reserve authored spellings in one native routine. Reserve the actual local word supplied by the target for the executor and use one collision-free spelling for every reference. Assign the remaining storage from shared origins or a Rust-only role after substitution. Preserve the exact authored choice and join generated words with underscores. Try each candidate before numbering a collision. */
export function spellings(
    tree: mut<Tree>,
    first: uint32,
    page: Source | null,
    homes: uint32,
    origins: Origins | null,
): void {
    design();
}

/** [lld] The physical representation chosen once for this binding. */
export class Home {
    /** [lld] This storage requires a consuming use at its projected end. */
    readonly explicitEnd: boolean;
    /** [lld] A local option carrying stored references needs an explicit vacancy after a consuming call across blocks. */
    readonly guardedLoan: boolean;

    /** [lld] Record only native choices. The selected binding retains its own rights. */
    constructor(explicitEnd: boolean, guardedLoan: boolean) {
        design();
    }
}

/** [lld] Use the authorized declaration loan for an owned input to an immutable local without an explicit end. Keep the representation for all its uses. */
export function localMode(layout: Layout, row: Binding): PassingMode {
    design();
}

/** [lld] Use body.binding(id) for named and generated homes, preserving the owner stamp. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Reserve the authored local words together before spelling any of them. Use body.bindings in position order. Choose scalar, Rust reference, stable cell, separate initialized parts or frame field. Honor requiresBacking and the six storage.list demands. A null list never permits specialization. */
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

/** [lld] Allocate the home for an input held across deferred activation. Preserve exactly the reference form of its initializer. */
export function inputHome(tree: mut<Tree>, value: Id<Expression>): Id<Name> {
    design();
}

/** [lld] Establish a pattern binding that always carries a Rust reference. Keep the hint separate from the assigned name. */
export function referenceHome(tree: mut<Tree>, hint: string): Id<Name> {
    design();
}

/** [lld] Render a candidate with authored spelling or native word breaks. */
export function localWord(choices: Suggestion, position: uint32): string | null {
    design();
}

/** [lld] Render the first candidate for a role with no enclosing subject. */
export function primaryWord(choices: Suggestion): string {
    design();
}

/** [lld] Preserve a shared address on an input hold or a lent local when its evaluated value is a reference. */
export function retainReference(tree: mut<Tree>, name: Id<Name>, value: Id<Expression>): void {
    design();
}
