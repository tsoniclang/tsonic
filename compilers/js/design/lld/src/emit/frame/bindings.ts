import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Binding as Native } from "../../tree/binding.js";
import type { Id } from "@base/identity/id";
import { design } from "../../../design.js";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { BindingRef } from "@core/bodies/structure";
import type { borrow, mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { ExpressionId } from "./expression.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";

/** [lld] Choose JavaScript homes once in the selected binding order. Keep each choice stable across captures and pauses. */
/** [lld] Use body.binding to resolve a local reference and its declaration, rights and lifetime. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Keep the author spelling or format the shared alternatives as lower camel case once. The tree retains only native text and preference order. */
export function fromOrigin(link: mut<Link>, authored: string | null, names: Suggestion): Native {
    design();
}

/** [lld] Native expressions indexed by this body's stamped binding references. */
export class Homes {
    /** [lld] Apply the same stable-input rule to borrowed receivers as to explicit loans. Visit SelectedBody.bindings once in BindingRef order, including implicit inputs and generated storage. Keep authored names. For unnamed storage use the selected binding names through fromOrigin. Allocate cells, parameter keys and guarded holes. Bind signature.captures to Link.creation coordinates in order, including the key for an address. Defer declarations to their actual scopes. */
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

    /** [lld] Let the base, key and value of a saved operand stand for an unnamed home. All of them can be repeated. The home then has no declaration. */
    alias(this: mut<Homes>, id: BindingRef, base: ExpressionId, key: ExpressionId | null, value: ExpressionId): void {
        design();
    }

    /** [lld] Return to the declaration of the home before it is written again. */
    restore(this: mut<Homes>, id: BindingRef): void {
        design();
    }

    /** [lld] Whether the home has neither an authored name nor a cell. */
    unnamed(id: BindingRef): boolean {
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

/** [lld] Mark only the selected receiver and formal parameters that use the private direct class convention. */
function directInputs(source: Source): Uint32Vector {
    design();
}
