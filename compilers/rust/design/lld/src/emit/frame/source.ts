import type { BindingRef } from "@core/bodies/structure";
/** [lld]
 * Owns one immutable definition body and its projected cleanup. Use the same stamp for the entire visit.
 * Select the published host or nested arrow from the definition, keeping closed storage evidence at the corresponding site.
 * Admission checks every actual separately. There is no fallback to a closed member when a joined body is required.
 * Excludes program body tables, substitution and verification pools.
 */
import type { Projection } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup } from "@program/targets/control/cleanup";
import { type owned } from "@platform/core";
import { design } from "../../../design.js";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";

/** [lld] Resolve the published body for this definition, including an arrow, in its admitted domain. Borrow from this layout only. */
export function selectedBody(layout: Layout, number: uint32, domain: Domain): borrow<SelectedBody, layout> {
    design();
}

/** [lld] One native caller-loan convention for a task producer and a direct wait on it. Read receiver, parameters and environment from the selected child signature. Include caller addresses inside a read view as well as direct references. */
export function callerLoan(program: Program, layout: Layout, body: SelectedBody): boolean {
    design();
}

/** [lld] Read shared answers throughout native tree construction. */
export class Source {
    /** [lld] Immutable program declarations. */
    readonly program: borrow<Program, program>;
    /** [lld] Selected layouts and linked facts. */
    readonly layout: borrow<Layout, layout>;
    /** [lld] Stamped body supplying statements, expressions, bindings and events. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Single projection for the chosen Rust storage. */
    readonly cleanup: Cleanup;
    /** [lld] Report the physical storage of a projected field, including a field common to all selected arms. Null for other projections. */
    fieldView(kind: Projection<Use>): boolean | null {
        design();
    }

    /** [lld] Use the selected direct body's input slots and the shared binding supplier for declared read locals. Preserve closure and generic conventions. A borrowed field already stores the view even when its supplier is a whole place. */
    wholeBinding(id: BindingRef): boolean {
        design();
    }

    /** [lld] Read declared types from the same published definition body used at entry. Admission checks use closed storage separately. */
    written(): borrow<SelectedBody, this> {
        design();
    }

    /** [lld] Consult the selected result for a borrowing routine. */
    wholeResult(): boolean {
        design();
    }
    /** [lld] A borrowed optional payload is returned by address, with a scalar read only at the closed call. */
    optionalResult(): boolean {
        design();
    }

    /** [lld] Whether the binding is the receiver or a parameter of this body. Rust keeps the storage behind two inputs apart. */
    isInput(id: BindingRef): boolean {
        design();
    }
    /** [lld] Retain the inputs independently of the mutable native tree. */
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        design();
    }
}
