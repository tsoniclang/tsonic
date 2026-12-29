import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Frame } from "./frame.js";
import type { Stored } from "../values/place.js";
import type { Binding as Native } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
/** [lld] Choose JavaScript homes once in the selected binding order. Keep each choice stable across captures and pauses. */
import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";

/** [lld] Use body.binding to resolve a local reference and its declaration, rights and lifetime. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Native expressions indexed by this body's stamped binding references. */
export class Homes {
    /** [lld] Visit SelectedBody.bindings once in BindingRef order, including implicit inputs and generated storage. Allocate names, cells, parameter keys and guarded holes. Bind signature.captures to Link.creation coordinates in order, including the key for an address. Defer declarations to their actual scopes. */
    constructor(link: mut<Link>, source: Source) {
        design();
    }

    /** [lld] Binding allocated for the declaration of this formal or local. A captured coordinate has no local declaration. */
    name(id: BindingRef): Id<Native> {
        design();
    }

    /** [lld] Separately allocated key binding of an incoming or saved address. */
    keyName(id: BindingRef): Id<Native> {
        design();
    }

    /** [lld] Return the local, cell content, receiver or environment member for a previously chosen home. */
    value(id: BindingRef): ExpressionId {
        design();
    }

    /** [lld] Retain the address key of an incoming or saved loan, when present. */
    key(id: BindingRef): ExpressionId | null {
        design();
    }

    /** [lld] Return a stable address base only for a home requiring one. */
    base(id: BindingRef): ExpressionId {
        design();
    }
}

/** [lld] Return the empty list for GC storage. Never discard an observable hook, unlock, release of a loan or guard change. */
export function retained(): List<BindingRef> {
    design();
}

/** [lld] Install an acquired value, cell or base and key pair into its chosen home. A direct reference already supplied by this exact home needs no second declaration. Compare only identities issued by Homes. */
export function declare(frame: mut<Frame>, source: Source, id: BindingRef, input: Stored | null): void {
    design();
}

/** [lld] Mark only the selected receiver and formal parameters that use the private direct class convention. */
function directInputs(source: Source): Uint32Vector {
    design();
}

/** [lld] Assign the selected value, cell or pair to one save slot. A pending exit needs routine scope, an arm save needs the surrounding expression scope. */
export function storeSlot(
    frame: mut<Frame>,
    source: Source,
    id: BindingRef,
    input: Stored,
    throughExit: boolean,
): void {
    design();
}
