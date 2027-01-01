import type { BindingRef } from "@core/bodies/structure";
/** [lld]
 * Whole loans for a closed local union depend on the supplied places even inside a shared routine.
 * Owns: The body read for one admitted host body.
 * Read the storage witness of the published group for a host implementation. Leave all other domains and all nonrepresentative checks on the original selection.
 * Excludes: Program body tables, substitution and verification pools.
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

/** [lld] Return selection.body(number, domain). Rust admission has already rejected any device demand. Borrow only within this selection. */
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

    /** [lld] Read the declared types from the final written representative. Physical
     * conventions and checks of nonrepresentative members use their own closed selection. */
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
